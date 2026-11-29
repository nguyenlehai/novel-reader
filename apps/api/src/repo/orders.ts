import type { AppId } from '@truyen/shared'

export type ProductKind = 'topup' | 'membership'
export type OrderStatus = 'pending' | 'paid' | 'failed' | 'cancelled' | 'refunded'
export type PaymentProvider = 'payos' | 'lemonsqueezy' | 'sandbox'

export type OrderRow = {
    order_id: string
    user_id: string
    product_id: string
    product_kind: ProductKind
    amount: number
    currency: string
    status: OrderStatus
    provider: PaymentProvider
    provider_ref: string | null
    created_at: number
    updated_at: number
}

export type OrderView = {
    orderId: string
    productId: string
    productKind: ProductKind
    amount: number
    currency: string
    status: OrderStatus
    provider: PaymentProvider
    createdAt: number
    updatedAt: number
}

const ORDER_COLUMNS = `order_id, user_id, product_id, product_kind, amount, currency, status, provider,
  provider_ref, created_at, updated_at`

export function toOrderView(row: OrderRow): OrderView {
    return {
        orderId: row.order_id,
        productId: row.product_id,
        productKind: row.product_kind,
        amount: row.amount,
        currency: row.currency,
        status: row.status,
        provider: row.provider,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
    }
}

export type NewOrder = {
    orderId: string
    userId: string
    productId: string
    productKind: ProductKind
    amount: number
    currency: string
    provider: PaymentProvider
}

export async function insertOrder(db: D1Database, appId: AppId, order: NewOrder, now: number): Promise<OrderRow> {
    const row = await db.prepare(
        `INSERT INTO orders (app_id, order_id, user_id, product_id, product_kind, amount, currency, status,
                             provider, provider_ref, fulfill_nonce, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, NULL, NULL, ?, ?)
         RETURNING ${ORDER_COLUMNS}`,
    ).bind(
        appId,
        order.orderId,
        order.userId,
        order.productId,
        order.productKind,
        order.amount,
        order.currency,
        order.provider,
        now,
        now,
    ).first<OrderRow>()
    if (!row) {
        throw new Error('Order insert returned no row')
    }
    return row
}

export async function findOrder(db: D1Database, appId: AppId, orderId: string): Promise<OrderRow | null> {
    return db.prepare(`SELECT ${ORDER_COLUMNS} FROM orders WHERE app_id = ? AND order_id = ?`)
        .bind(appId, orderId)
        .first<OrderRow>()
}

/** pending -> paid transition; only the caller holding `nonce` may fulfil the order. */
export function markOrderPaidStatement(
    db: D1Database,
    appId: AppId,
    orderId: string,
    nonce: string,
    providerRef: string | null,
    now: number,
): D1PreparedStatement {
    return db.prepare(
        `UPDATE orders SET status = 'paid', fulfill_nonce = ?, provider_ref = COALESCE(?, provider_ref), updated_at = ?
          WHERE app_id = ? AND order_id = ? AND status = 'pending'`,
    ).bind(nonce, providerRef, now, appId, orderId)
}

export async function setOrderProviderRef(
    db: D1Database,
    appId: AppId,
    orderId: string,
    providerRef: string,
    now: number,
): Promise<void> {
    await db.prepare(`UPDATE orders SET provider_ref = ?, updated_at = ? WHERE app_id = ? AND order_id = ?`)
        .bind(providerRef, now, appId, orderId)
        .run()
}

export async function markOrderFailed(db: D1Database, appId: AppId, orderId: string, now: number): Promise<void> {
    await db.prepare(
        `UPDATE orders SET status = 'failed', updated_at = ? WHERE app_id = ? AND order_id = ? AND status = 'pending'`,
    ).bind(now, appId, orderId).run()
}

export async function paymentEventSeen(
    db: D1Database,
    appId: AppId,
    provider: PaymentProvider,
    eventId: string,
): Promise<boolean> {
    const row = await db.prepare(
        `SELECT 1 AS found FROM payment_events WHERE app_id = ? AND provider = ? AND event_id = ?`,
    ).bind(appId, provider, eventId).first<{ found: number }>()
    return row !== null
}

export async function recordPaymentEvent(
    db: D1Database,
    appId: AppId,
    provider: PaymentProvider,
    eventId: string,
    payloadHash: string,
    now: number,
): Promise<void> {
    await db.prepare(
        `INSERT OR IGNORE INTO payment_events (app_id, provider, event_id, payload_hash, processed_at)
         VALUES (?, ?, ?, ?, ?)`,
    ).bind(appId, provider, eventId, payloadHash, now).run()
}
