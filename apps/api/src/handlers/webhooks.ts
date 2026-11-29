import type { RequestContext } from '../context.ts'
import type { OrderRow, PaymentProvider } from '../repo/orders.ts'
import { ApiError } from '@truyen/shared'
import { parseJsonText, validate } from '../http.ts'
import { sha256Hex } from '../lib/crypto.ts'
import { fulfillOrder } from '../payments/fulfill.ts'
import { metaConfig, sendMetaPurchase } from '../payments/meta-capi.ts'
import { payosPaymentSchema, payosWebhookSchema, verifyPayosSignature } from '../payments/payos.ts'
import { amountFromMinorUnits, resolveProduct } from '../payments/products.ts'
import { returnUrl, webBaseUrl } from '../payments/sandbox.ts'
import { findOrder, paymentEventSeen, recordPaymentEvent } from '../repo/orders.ts'
import { findUser } from '../repo/users.ts'

export type WebhookOutcome = {
    received: true
    duplicate?: boolean
    fulfilled?: boolean
    ignored?: string
}

function invalidSignature(): ApiError {
    return new ApiError('AUTH_REQUIRED', 'Invalid webhook signature')
}

/** Fire-and-forget Meta Conversions API Purchase (event_id = order id). */
export async function notifyPurchase(ctx: RequestContext, order: OrderRow): Promise<void> {
    const config = metaConfig(ctx.env, ctx.appId)
    const product = resolveProduct(ctx.market, order.product_id)
    if (!config || !product) {
        return
    }
    const user = await findUser(ctx.db, ctx.appId, order.user_id)
    const sourceUrl = (() => {
        try {
            return returnUrl(webBaseUrl(ctx.env, ctx.appId), ctx.market, product, order.order_id)
        }
        catch {
            return null
        }
    })()
    ctx.waitUntil(sendMetaPurchase(ctx.deps.fetch, config, {
        orderId: order.order_id,
        userId: order.user_id,
        email: user?.email ?? null,
        productId: order.product_id,
        value: amountFromMinorUnits(ctx.market, order.amount),
        currency: order.currency,
        eventTime: ctx.now,
        sourceUrl,
    }, ctx.deps.logger))
}

/** Shared tail of every provider webhook: dedupe, fulfil, record, notify. */
export async function settleOrder(
    ctx: RequestContext,
    provider: PaymentProvider,
    eventId: string,
    order: OrderRow,
    providerRef: string | null,
): Promise<WebhookOutcome> {
    const fulfilled = await fulfillOrder(ctx, order, providerRef)
    await recordPaymentEvent(ctx.db, ctx.appId, provider, eventId, await sha256Hex(ctx.rawBody), ctx.now)
    if (fulfilled) {
        await notifyPurchase(ctx, order)
    }
    return { received: true, fulfilled }
}

function ignore(ctx: RequestContext, provider: PaymentProvider, reason: string): WebhookOutcome {
    ctx.deps.logger.warn('webhook_ignored', { appId: ctx.appId, provider, reason })
    return { received: true, ignored: reason }
}

/** POST webhooks/payos — HMAC-SHA256 over the alphabetically sorted `data` fields. */
export async function payosWebhook(ctx: RequestContext): Promise<WebhookOutcome> {
    const checksumKey = ctx.env.PAYOS_CHECKSUM_KEY
    if (!checksumKey) {
        throw new ApiError('REMOTE_PAUSED', 'payOS is not configured')
    }
    const envelope = payosWebhookSchema.safeParse(parseJsonText(ctx.rawBody))
    if (!envelope.success || !(await verifyPayosSignature(envelope.data.data, envelope.data.signature, checksumKey))) {
        throw invalidSignature()
    }
    const payment = validate(envelope.data.data, payosPaymentSchema)
    const eventId = `order:${payment.orderCode}`
    if (await paymentEventSeen(ctx.db, ctx.appId, 'payos', eventId)) {
        return { received: true, duplicate: true }
    }
    if (envelope.data.code !== '00' || payment.code !== '00') {
        return ignore(ctx, 'payos', 'not-paid')
    }
    const order = await findOrder(ctx.db, ctx.appId, String(payment.orderCode))
    if (!order || order.provider !== 'payos') {
        return ignore(ctx, 'payos', 'unknown-order')
    }
    if (order.amount !== payment.amount) {
        ctx.deps.logger.error('webhook_amount_mismatch', { appId: ctx.appId, provider: 'payos', orderId: order.order_id })
        return { received: true, ignored: 'amount-mismatch' }
    }
    return settleOrder(ctx, 'payos', eventId, order, payment.reference ?? payment.paymentLinkId ?? null)
}
