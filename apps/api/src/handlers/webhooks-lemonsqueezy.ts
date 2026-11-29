import type { RequestContext } from '../context.ts'
import type { LemonEvent } from '../payments/lemonsqueezy.ts'
import type { WebhookOutcome } from './webhooks.ts'
import { ApiError } from '@truyen/shared'
import { parseJsonText } from '../http.ts'
import { sha256Hex } from '../lib/crypto.ts'
import { lemonEventSchema, membershipStatusFor, readIsoTime, verifyLemonSignature } from '../payments/lemonsqueezy.ts'
import { resolveProduct } from '../payments/products.ts'
import { syncProviderMembership } from '../repo/memberships.ts'
import { findOrder, paymentEventSeen, recordPaymentEvent } from '../repo/orders.ts'
import { findUser } from '../repo/users.ts'
import { settleOrder } from './webhooks.ts'

const SUBSCRIPTION_EVENTS: ReadonlySet<string> = new Set([
    'subscription_created',
    'subscription_updated',
    'subscription_cancelled',
    'subscription_resumed',
    'subscription_expired',
])

type Custom = NonNullable<LemonEvent['meta']['custom_data']>

function ignored(ctx: RequestContext, reason: string): WebhookOutcome {
    ctx.deps.logger.warn('webhook_ignored', { appId: ctx.appId, provider: 'lemonsqueezy', reason })
    return { received: true, ignored: reason }
}

async function handleOrder(ctx: RequestContext, event: LemonEvent, custom: Custom, eventId: string): Promise<WebhookOutcome> {
    if (event.data.attributes.status !== 'paid' || !custom.order_id) {
        return ignored(ctx, 'order-not-paid')
    }
    const order = await findOrder(ctx.db, ctx.appId, custom.order_id)
    if (!order || order.provider !== 'lemonsqueezy' || order.user_id !== custom.user_id) {
        return ignored(ctx, 'unknown-order')
    }
    if (event.data.attributes.currency !== undefined && event.data.attributes.currency !== order.currency) {
        return ignored(ctx, 'currency-mismatch')
    }
    return settleOrder(ctx, 'lemonsqueezy', eventId, order, event.data.id)
}

/** Mirrors subscription state: active until renews_at, cancelled until ends_at, expired otherwise. */
async function handleSubscription(ctx: RequestContext, event: LemonEvent, custom: Custom, eventId: string): Promise<WebhookOutcome> {
    const product = resolveProduct(ctx.market, custom.product_id)
    const user = await findUser(ctx.db, ctx.appId, custom.user_id)
    if (!product || product.kind !== 'membership' || !user) {
        return ignored(ctx, 'unknown-subscription')
    }
    const { attributes } = event.data
    const status = membershipStatusFor(attributes.status)
    const renewsAt = readIsoTime(attributes.renews_at)
    const endsAt = readIsoTime(attributes.ends_at)
    const periodEnd = status === 'active'
        ? renewsAt ?? ctx.now + product.periodMs
        : status === 'cancelled' ? endsAt ?? renewsAt ?? ctx.now : Math.min(endsAt ?? ctx.now, ctx.now)
    await syncProviderMembership(ctx.db, {
        appId: ctx.appId,
        userId: user.user_id,
        plan: product.productId,
        status,
        periodEnd,
        provider: 'lemonsqueezy',
        providerRef: event.data.id,
        eventAt: readIsoTime(attributes.updated_at) ?? ctx.now,
    })
    await recordPaymentEvent(ctx.db, ctx.appId, 'lemonsqueezy', eventId, await sha256Hex(ctx.rawBody), ctx.now)
    return { received: true, fulfilled: true }
}

function eventIdFor(event: LemonEvent): string {
    const updatedAt = typeof event.data.attributes.updated_at === 'string' ? event.data.attributes.updated_at : ''
    return `${event.meta.event_name}:${event.data.id}:${updatedAt}`.slice(0, 200)
}

/** POST webhooks/lemonsqueezy — X-Signature = hex HMAC-SHA256(raw body, signing secret). */
export async function lemonSqueezyWebhook(ctx: RequestContext): Promise<WebhookOutcome> {
    const secret = ctx.env.LEMONSQUEEZY_WEBHOOK_SECRET
    if (!secret) {
        throw new ApiError('REMOTE_PAUSED', 'Lemon Squeezy is not configured')
    }
    const signature = ctx.request.headers.get('X-Signature') ?? ''
    if (!signature || !(await verifyLemonSignature(ctx.rawBody, signature, secret))) {
        throw new ApiError('AUTH_REQUIRED', 'Invalid webhook signature')
    }
    const parsed = lemonEventSchema.safeParse(parseJsonText(ctx.rawBody))
    if (!parsed.success) {
        throw new ApiError('VALIDATION', 'Unrecognised Lemon Squeezy payload')
    }
    const event = parsed.data
    const custom = event.meta.custom_data
    if (!custom || custom.app_id !== ctx.appId) {
        return ignored(ctx, 'foreign-or-missing-custom-data')
    }
    const eventId = eventIdFor(event)
    if (await paymentEventSeen(ctx.db, ctx.appId, 'lemonsqueezy', eventId)) {
        return { received: true, duplicate: true }
    }
    if (event.meta.event_name === 'order_created') {
        return handleOrder(ctx, event, custom, eventId)
    }
    if (SUBSCRIPTION_EVENTS.has(event.meta.event_name)) {
        return handleSubscription(ctx, event, custom, eventId)
    }
    return ignored(ctx, 'unhandled-event')
}
