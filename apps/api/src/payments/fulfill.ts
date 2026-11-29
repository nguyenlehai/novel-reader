import type { AppId, MarketConfig } from '@truyen/shared'
import type { OrderRow } from '../repo/orders.ts'
import { randomId } from '../lib/crypto.ts'
import { extendMembershipStatement } from '../repo/memberships.ts'
import { markOrderPaidStatement } from '../repo/orders.ts'
import { creditStatement } from '../repo/wallet.ts'
import { requireProduct } from './products.ts'

export type FulfillContext = {
    db: D1Database
    appId: AppId
    market: MarketConfig
    now: number
}

/**
 * pending -> paid plus the coin credit or membership extension in one batch. The order
 * transition carries a nonce, so a replayed webhook or a double click never credits twice.
 * Returns true only for the call that actually fulfilled the order.
 */
export async function fulfillOrder(ctx: FulfillContext, order: OrderRow, providerRef: string | null): Promise<boolean> {
    const product = requireProduct(ctx.market, order.product_id)
    const nonce = randomId()
    const ownsOrder = {
        clause: 'EXISTS (SELECT 1 FROM orders WHERE app_id = ? AND order_id = ? AND fulfill_nonce = ?)',
        params: [ctx.appId, order.order_id, nonce],
    }
    const grant = product.kind === 'topup'
        ? creditStatement(ctx.db, {
                appId: ctx.appId,
                userId: order.user_id,
                bucket: 'paid',
                amount: product.coins,
                kind: 'topup',
                ref: order.order_id,
                idempotencyKey: `order:${order.order_id}`,
                now: ctx.now,
            }, ownsOrder)
        : extendMembershipStatement(ctx.db, {
                appId: ctx.appId,
                userId: order.user_id,
                plan: product.productId,
                periodMs: product.periodMs,
                provider: order.provider,
                providerRef,
                orderId: order.order_id,
                nonce,
                now: ctx.now,
            })
    const [transition] = await ctx.db.batch([
        markOrderPaidStatement(ctx.db, ctx.appId, order.order_id, nonce, providerRef, ctx.now),
        grant,
    ])
    return (transition?.meta.changes ?? 0) > 0
}
