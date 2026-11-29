import type { AppId, Membership, MembershipStatus } from '@truyen/shared'

export type MembershipRow = {
    plan: string
    status: MembershipStatus
    current_period_end: number
}

export type MembershipView = Membership & { active: boolean }

/** A cancelled membership stays active until the end of the paid period. */
export function isMembershipActive(row: MembershipRow | null, now: number): boolean {
    return row !== null && row.status !== 'expired' && row.current_period_end > now
}

export function toMembershipView(row: MembershipRow | null, now: number): MembershipView | null {
    if (!row) {
        return null
    }
    const active = isMembershipActive(row, now)
    return {
        plan: row.plan,
        status: active ? row.status : 'expired',
        currentPeriodEnd: row.current_period_end,
        active,
    }
}

export async function findMembership(db: D1Database, appId: AppId, userId: string): Promise<MembershipRow | null> {
    return db.prepare(
        `SELECT plan, status, current_period_end FROM memberships WHERE app_id = ? AND user_id = ?`,
    ).bind(appId, userId).first<MembershipRow>()
}

export type MembershipExtension = {
    appId: AppId
    userId: string
    plan: string
    periodMs: number
    provider: string
    providerRef: string | null
    orderId: string
    nonce: string
    now: number
}

/** Extends (or starts) a membership, only for the order fulfilment that owns `nonce`. */
export function extendMembershipStatement(db: D1Database, input: MembershipExtension): D1PreparedStatement {
    return db.prepare(
        `INSERT INTO memberships (app_id, user_id, plan, status, current_period_end, provider, provider_ref,
                                  created_at, updated_at)
         SELECT ?, ?, ?, 'active', ? + ?, ?, ?, ?, ?
          WHERE EXISTS (SELECT 1 FROM orders WHERE app_id = ? AND order_id = ? AND fulfill_nonce = ?)
         ON CONFLICT (app_id, user_id) DO UPDATE SET
           plan = excluded.plan, status = 'active',
           current_period_end = MAX(memberships.current_period_end, ?) + ?,
           provider = excluded.provider, provider_ref = excluded.provider_ref, updated_at = excluded.updated_at`,
    ).bind(
        input.appId,
        input.userId,
        input.plan,
        input.now,
        input.periodMs,
        input.provider,
        input.providerRef,
        input.now,
        input.now,
        input.appId,
        input.orderId,
        input.nonce,
        input.now,
        input.periodMs,
    )
}

export type ProviderMembership = {
    appId: AppId
    userId: string
    plan: string
    status: MembershipStatus
    periodEnd: number
    provider: string
    providerRef: string
    eventAt: number
}

/** Mirrors a provider subscription state; older events never overwrite newer ones. */
export async function syncProviderMembership(db: D1Database, input: ProviderMembership): Promise<void> {
    await db.prepare(
        `INSERT INTO memberships (app_id, user_id, plan, status, current_period_end, provider, provider_ref,
                                  created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (app_id, user_id) DO UPDATE SET
           plan = excluded.plan, status = excluded.status, current_period_end = excluded.current_period_end,
           provider = excluded.provider, provider_ref = excluded.provider_ref, updated_at = excluded.updated_at
         WHERE excluded.updated_at >= memberships.updated_at`,
    ).bind(
        input.appId,
        input.userId,
        input.plan,
        input.status,
        input.periodEnd,
        input.provider,
        input.providerRef,
        input.eventAt,
        input.eventAt,
    ).run()
}
