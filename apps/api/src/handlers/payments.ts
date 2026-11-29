import type { CheckoutResult } from '@truyen/shared'
import type { RequestContext } from '../context.ts'
import type { Product } from '../payments/products.ts'
import type { OrderRow, PaymentProvider } from '../repo/orders.ts'
import type { UserRow } from '../repo/users.ts'
import { ApiError, checkoutSchema } from '@truyen/shared'
import { z } from 'zod'
import { requireSession } from '../auth/session.ts'
import { requireIdempotencyKey, runIdempotent } from '../guards/idempotency.ts'
import { parseJsonBody } from '../http.ts'
import { sha256Hex } from '../lib/crypto.ts'
import { errorMessage } from '../log.ts'
import { fulfillOrder } from '../payments/fulfill.ts'
import { createLemonCheckout, lemonSqueezyConfig } from '../payments/lemonsqueezy.ts'
import { createPayosPaymentLink, payosConfig } from '../payments/payos.ts'
import { amountInMinorUnits, newOrderCode, requireProduct } from '../payments/products.ts'
import { returnUrl, sandboxCheckoutUrl, sandboxEnabled, webBaseUrl } from '../payments/sandbox.ts'
import { findMembership, toMembershipView } from '../repo/memberships.ts'
import { findOrder, insertOrder, markOrderFailed, setOrderProviderRef, toOrderView } from '../repo/orders.ts'
import { findUser } from '../repo/users.ts'
import { getWallet } from '../repo/wallet.ts'

const CHECKOUT_TTL_MS = 30 * 60_000
const sandboxCompleteSchema = z.object({ orderId: z.string().regex(/^\d{1,20}$/) })

export type CheckoutResponse = CheckoutResult & { orderId: string }

function selectProvider(ctx: RequestContext): PaymentProvider {
    if (ctx.market.id === 'vn' && payosConfig(ctx.env)) {
        return 'payos'
    }
    if (ctx.market.id === 'us' && lemonSqueezyConfig(ctx.env)) {
        return 'lemonsqueezy'
    }
    if (sandboxEnabled(ctx.env)) {
        return 'sandbox'
    }
    throw new ApiError('REMOTE_PAUSED', 'Payments are not configured yet')
}

async function payosUrl(ctx: RequestContext, order: OrderRow, product: Product, base: string): Promise<string> {
    const config = payosConfig(ctx.env)
    if (!config) {
        throw new ApiError('REMOTE_PAUSED', 'Payments are not configured yet')
    }
    const back = returnUrl(base, ctx.market, product, order.order_id)
    const link = await createPayosPaymentLink(ctx.deps.fetch, config, {
        orderCode: Number(order.order_id),
        amount: order.amount,
        description: `TTN${order.order_id.slice(-6)}`,
        itemName: product.name.slice(0, 50),
        returnUrl: back,
        cancelUrl: back,
        expiredAt: Math.floor((ctx.now + CHECKOUT_TTL_MS) / 1000),
    })
    if (link.paymentLinkId) {
        await setOrderProviderRef(ctx.db, ctx.appId, order.order_id, link.paymentLinkId, ctx.now)
    }
    return link.checkoutUrl
}

async function lemonUrl(ctx: RequestContext, order: OrderRow, product: Product, base: string, user: UserRow | null): Promise<string> {
    const config = lemonSqueezyConfig(ctx.env)
    const variantId = config?.variants.get(product.productId)
    if (!config || !variantId) {
        throw new ApiError('REMOTE_PAUSED', 'This product is not available for purchase yet')
    }
    const link = await createLemonCheckout(ctx.deps.fetch, config, {
        variantId,
        email: user?.email ?? '',
        custom: { app_id: ctx.appId, user_id: order.user_id, product_id: product.productId, order_id: order.order_id },
        redirectUrl: returnUrl(base, ctx.market, product, order.order_id),
        expiresAt: new Date(ctx.now + CHECKOUT_TTL_MS).toISOString(),
    })
    return link.checkoutUrl
}

async function providerUrl(ctx: RequestContext, order: OrderRow, product: Product, base: string): Promise<string> {
    if (order.provider === 'sandbox') {
        return sandboxCheckoutUrl(base, ctx.market, order.order_id)
    }
    try {
        return order.provider === 'payos'
            ? await payosUrl(ctx, order, product, base)
            : await lemonUrl(ctx, order, product, base, await findUser(ctx.db, ctx.appId, order.user_id))
    }
    catch (error) {
        if (error instanceof ApiError) {
            throw error
        }
        ctx.deps.logger.error('checkout_provider_failed', { appId: ctx.appId, provider: order.provider, message: errorMessage(error) })
        throw new ApiError('SERVER', 'The payment provider is unavailable. Please try again later.', 502)
    }
}

async function startCheckout(ctx: RequestContext, userId: string, product: Product): Promise<CheckoutResponse> {
    const provider = selectProvider(ctx)
    const base = webBaseUrl(ctx.env, ctx.appId)
    const order = await insertOrder(ctx.db, ctx.appId, {
        orderId: newOrderCode(ctx.now),
        userId,
        productId: product.productId,
        productKind: product.kind,
        amount: amountInMinorUnits(ctx.market, product.price),
        currency: ctx.market.fiat.code,
        provider,
    }, ctx.now)
    try {
        const checkoutUrl = await providerUrl(ctx, order, product, base)
        return { checkoutUrl, sandbox: provider === 'sandbox', orderId: order.order_id }
    }
    catch (error) {
        await markOrderFailed(ctx.db, ctx.appId, order.order_id, ctx.now)
        throw error
    }
}

/** POST me/checkout {productId} + Idempotency-Key. Amounts always come from the market config. */
export async function checkout(ctx: RequestContext): Promise<CheckoutResponse> {
    const session = requireSession(ctx)
    const input = parseJsonBody(ctx.rawBody, checkoutSchema)
    const product = requireProduct(ctx.market, input.productId)
    const call = {
        db: ctx.db,
        appId: ctx.appId,
        userId: session.userId,
        key: requireIdempotencyKey(ctx.request),
        scope: 'checkout',
        requestHash: await sha256Hex(JSON.stringify(input)),
        now: ctx.now,
        logger: ctx.deps.logger,
    }
    return runIdempotent(call, () => startCheckout(ctx, session.userId, product))
}

async function requireOwnOrder(ctx: RequestContext, orderId: string): Promise<OrderRow> {
    const session = requireSession(ctx)
    const order = await findOrder(ctx.db, ctx.appId, orderId)
    if (!order || order.user_id !== session.userId) {
        throw new ApiError('NOT_FOUND', 'Order not found')
    }
    return order
}

export async function orderStatus(ctx: RequestContext): Promise<unknown> {
    const orderId = ctx.params.orderId ?? ''
    if (!/^\d{1,20}$/.test(orderId)) {
        throw new ApiError('NOT_FOUND', 'Order not found')
    }
    return { order: toOrderView(await requireOwnOrder(ctx, orderId)) }
}

/** POST me/sandbox/complete — only with SANDBOX_PAYMENTS=1 and only for sandbox orders. */
export async function sandboxComplete(ctx: RequestContext): Promise<unknown> {
    if (!sandboxEnabled(ctx.env)) {
        throw new ApiError('NOT_FOUND', 'Sandbox payments are disabled')
    }
    const input = parseJsonBody(ctx.rawBody, sandboxCompleteSchema)
    const order = await requireOwnOrder(ctx, input.orderId)
    if (order.provider !== 'sandbox') {
        throw new ApiError('FORBIDDEN', 'Only sandbox orders can be completed here')
    }
    if (order.status !== 'pending' && order.status !== 'paid') {
        throw new ApiError('CONFLICT', `Order is ${order.status}`)
    }
    const fulfilled = await fulfillOrder(ctx, order, null)
    const [updated, wallet, membership] = await Promise.all([
        findOrder(ctx.db, ctx.appId, order.order_id),
        getWallet(ctx.db, ctx.appId, order.user_id),
        findMembership(ctx.db, ctx.appId, order.user_id),
    ])
    return {
        order: updated ? toOrderView(updated) : toOrderView(order),
        fulfilled,
        wallet,
        membership: toMembershipView(membership, ctx.now),
    }
}
