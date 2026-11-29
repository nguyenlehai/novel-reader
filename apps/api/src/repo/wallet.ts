import type { AppId, SpendPlan, Wallet } from '@truyen/shared'
import { makeWallet } from '@truyen/shared'
import { randomId } from '../lib/crypto.ts'

export type Bucket = 'paid' | 'bonus'
export type LedgerKind = 'topup' | 'bonus' | 'checkin' | 'ad_reward' | 'unlock' | 'refund' | 'adjust'

export type CreditEntry = {
    appId: AppId
    userId: string
    bucket: Bucket
    amount: number
    kind: LedgerKind
    ref: string
    idempotencyKey: string
    now: number
}

/** A server-side guard appended to a conditional insert. Never built from client input. */
export type SqlGuard = {
    clause: string
    params: readonly unknown[]
}

export async function getWallet(db: D1Database, appId: AppId, userId: string): Promise<Wallet> {
    const result = await db.prepare(
        `SELECT bucket, COALESCE(SUM(amount), 0) AS balance FROM wallet_ledger
          WHERE app_id = ? AND user_id = ? GROUP BY bucket`,
    ).bind(appId, userId).all<{ bucket: Bucket, balance: number }>()
    const balance = (bucket: Bucket) => result.results.find(row => row.bucket === bucket)?.balance ?? 0
    return makeWallet(balance('paid'), balance('bonus'))
}

/** Credit that is written at most once per idempotency key, optionally only when `guard` holds. */
export function creditStatement(db: D1Database, entry: CreditEntry, guard?: SqlGuard): D1PreparedStatement {
    const where = guard ? `WHERE ${guard.clause}` : ''
    return db.prepare(
        `INSERT OR IGNORE INTO wallet_ledger
           (app_id, entry_id, user_id, bucket, amount, kind, ref, idempotency_key, created_at)
         SELECT ?, ?, ?, ?, ?, ?, ?, ?, ? ${where}`,
    ).bind(
        entry.appId,
        randomId(),
        entry.userId,
        entry.bucket,
        entry.amount,
        entry.kind,
        entry.ref,
        entry.idempotencyKey,
        entry.now,
        ...(guard?.params ?? []),
    )
}

export type UnlockDebit = {
    appId: AppId
    userId: string
    plan: SpendPlan
    storyId: string
    chapterNo: number
    keyBase: string
    now: number
}

export function debitKeys(keyBase: string): { bonus: string, paid: string } {
    return { bonus: `${keyBase}:bonus`, paid: `${keyBase}:paid` }
}

/**
 * Writes the bonus and paid debit rows in ONE statement, only when both buckets still
 * hold enough and the chapter is not unlocked yet. Concurrent unlocks therefore can never
 * drive a bucket below zero (the overdraft trigger is a second line of defence).
 */
export function unlockDebitStatement(db: D1Database, debit: UnlockDebit): D1PreparedStatement {
    const keys = debitKeys(debit.keyBase)
    const ref = `${debit.storyId}:${debit.chapterNo}`
    const { appId, userId, now } = debit
    const bonusAmount = -debit.plan.fromBonus || 0
    const paidAmount = -debit.plan.fromPaid || 0
    return db.prepare(
        `INSERT OR IGNORE INTO wallet_ledger
           (app_id, entry_id, user_id, bucket, amount, kind, ref, idempotency_key, created_at)
         SELECT v.app_id, v.entry_id, v.user_id, v.bucket, v.amount, 'unlock', v.ref, v.idempotency_key, v.created_at
           FROM (SELECT ? AS app_id, ? AS entry_id, ? AS user_id, 'bonus' AS bucket, ? AS amount,
                        ? AS ref, ? AS idempotency_key, ? AS created_at
                 UNION ALL
                 SELECT ?, ?, ?, 'paid', ?, ?, ?, ?) AS v
          WHERE v.amount < 0
            AND (SELECT COALESCE(SUM(amount), 0) FROM wallet_ledger
                  WHERE app_id = ? AND user_id = ? AND bucket = 'bonus') >= ?
            AND (SELECT COALESCE(SUM(amount), 0) FROM wallet_ledger
                  WHERE app_id = ? AND user_id = ? AND bucket = 'paid') >= ?
            AND NOT EXISTS (SELECT 1 FROM unlocks
                             WHERE app_id = ? AND user_id = ? AND story_id = ? AND chapter_no = ?)`,
    ).bind(
        appId,
        randomId(),
        userId,
        bonusAmount,
        ref,
        keys.bonus,
        now,
        appId,
        randomId(),
        userId,
        paidAmount,
        ref,
        keys.paid,
        now,
        appId,
        userId,
        debit.plan.fromBonus,
        appId,
        userId,
        debit.plan.fromPaid,
        appId,
        userId,
        debit.storyId,
        debit.chapterNo,
    )
}

export async function countLedgerKindSince(
    db: D1Database,
    appId: AppId,
    userId: string,
    kind: LedgerKind,
    since: number,
): Promise<number> {
    const row = await db.prepare(
        `SELECT COUNT(*) AS total FROM wallet_ledger
          WHERE app_id = ? AND user_id = ? AND kind = ? AND created_at >= ?`,
    ).bind(appId, userId, kind, since).first<{ total: number }>()
    return row?.total ?? 0
}
