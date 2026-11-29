import type { AppId } from '@truyen/shared'

export type ChapterRef = {
    appId: AppId
    userId: string
    storyId: string
    chapterNo: number
}

export async function hasUnlock(db: D1Database, ref: ChapterRef): Promise<boolean> {
    const row = await db.prepare(
        `SELECT 1 AS found FROM unlocks WHERE app_id = ? AND user_id = ? AND story_id = ? AND chapter_no = ?`,
    ).bind(ref.appId, ref.userId, ref.storyId, ref.chapterNo).first<{ found: number }>()
    return row !== null
}

/** Records a coin unlock only if this request's debit rows (all `ledgerKeys`) exist. */
export function unlockAfterDebitStatement(
    db: D1Database,
    ref: ChapterRef,
    cost: number,
    ledgerKeys: readonly string[],
    now: number,
): D1PreparedStatement {
    const placeholders = ledgerKeys.map(() => '?').join(', ')
    return db.prepare(
        `INSERT OR IGNORE INTO unlocks (app_id, user_id, story_id, chapter_no, method, cost, created_at)
         SELECT ?, ?, ?, ?, 'coins', ?, ?
          WHERE (SELECT COUNT(*) FROM wallet_ledger
                  WHERE app_id = ? AND user_id = ? AND idempotency_key IN (${placeholders})) = ?`,
    ).bind(
        ref.appId,
        ref.userId,
        ref.storyId,
        ref.chapterNo,
        cost,
        now,
        ref.appId,
        ref.userId,
        ...ledgerKeys,
        ledgerKeys.length,
    )
}

export function freeUnlockStatement(db: D1Database, ref: ChapterRef, now: number): D1PreparedStatement {
    return db.prepare(
        `INSERT OR IGNORE INTO unlocks (app_id, user_id, story_id, chapter_no, method, cost, created_at)
         VALUES (?, ?, ?, ?, 'coins', 0, ?)`,
    ).bind(ref.appId, ref.userId, ref.storyId, ref.chapterNo, now)
}

export async function lastFreePassAt(db: D1Database, ref: ChapterRef): Promise<number | null> {
    const row = await db.prepare(
        `SELECT last_used_at FROM free_passes WHERE app_id = ? AND user_id = ? AND story_id = ?`,
    ).bind(ref.appId, ref.userId, ref.storyId).first<{ last_used_at: number }>()
    return row ? row.last_used_at : null
}

/** Claims the story's free pass with a unique `passRef` unless it was used after `cutoff`. */
export function claimFreePassStatement(
    db: D1Database,
    ref: ChapterRef,
    passRef: string,
    cutoff: number,
    now: number,
): D1PreparedStatement {
    return db.prepare(
        `INSERT INTO free_passes (app_id, user_id, story_id, last_used_at, last_ref)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (app_id, user_id, story_id) DO UPDATE SET
           last_used_at = excluded.last_used_at, last_ref = excluded.last_ref
         WHERE free_passes.last_used_at <= ?`,
    ).bind(ref.appId, ref.userId, ref.storyId, now, passRef, cutoff)
}

export function unlockWithFreePassStatement(
    db: D1Database,
    ref: ChapterRef,
    passRef: string,
    now: number,
): D1PreparedStatement {
    return db.prepare(
        `INSERT OR IGNORE INTO unlocks (app_id, user_id, story_id, chapter_no, method, cost, created_at)
         SELECT ?, ?, ?, ?, 'free_pass', 0, ?
          WHERE EXISTS (SELECT 1 FROM free_passes
                         WHERE app_id = ? AND user_id = ? AND story_id = ? AND last_ref = ?)`,
    ).bind(
        ref.appId,
        ref.userId,
        ref.storyId,
        ref.chapterNo,
        now,
        ref.appId,
        ref.userId,
        ref.storyId,
        passRef,
    )
}
