import type { AppId } from '@truyen/shared'
import type { Logger } from '../log.ts'
import { ApiError } from '@truyen/shared'
import { randomToken, sha256Hex } from '../lib/crypto.ts'
import { DAY_MS } from '../lib/time.ts'

export const REFRESH_TOKEN_TTL_MS = 30 * DAY_MS

type TokenState = {
    user_id: string
    rotated_at: number | null
    revoked_at: number | null
}

/** Creates a random 32-byte refresh token; only its SHA-256 hash is stored. */
export async function issueRefreshToken(db: D1Database, appId: AppId, userId: string, now: number): Promise<string> {
    const token = randomToken(32)
    const hash = await sha256Hex(token)
    await db.batch([
        db.prepare(
            `DELETE FROM refresh_tokens WHERE app_id = ? AND user_id = ? AND expires_at < ?`,
        ).bind(appId, userId, now),
        db.prepare(
            `INSERT INTO refresh_tokens (app_id, token_hash, user_id, created_at, expires_at, rotated_at, revoked_at)
             VALUES (?, ?, ?, ?, ?, NULL, NULL)`,
        ).bind(appId, hash, userId, now, now + REFRESH_TOKEN_TTL_MS),
    ])
    return token
}

async function revokeAllForUser(db: D1Database, appId: AppId, userId: string, now: number): Promise<void> {
    await db.prepare(
        `UPDATE refresh_tokens SET revoked_at = ? WHERE app_id = ? AND user_id = ? AND revoked_at IS NULL`,
    ).bind(now, appId, userId).run()
}

/**
 * Marks the presented token as rotated and returns its owner. Presenting an already
 * rotated token is treated as theft: every session of that user is revoked.
 */
export async function consumeRefreshToken(
    db: D1Database,
    appId: AppId,
    token: string,
    now: number,
    logger: Logger,
): Promise<string> {
    const hash = await sha256Hex(token)
    const rotated = await db.prepare(
        `UPDATE refresh_tokens SET rotated_at = ?
          WHERE app_id = ? AND token_hash = ? AND rotated_at IS NULL AND revoked_at IS NULL AND expires_at > ?
          RETURNING user_id`,
    ).bind(now, appId, hash, now).first<{ user_id: string }>()
    if (rotated) {
        return rotated.user_id
    }
    const state = await db.prepare(
        `SELECT user_id, rotated_at, revoked_at FROM refresh_tokens WHERE app_id = ? AND token_hash = ?`,
    ).bind(appId, hash).first<TokenState>()
    if (state && state.rotated_at !== null) {
        await revokeAllForUser(db, appId, state.user_id, now)
        logger.warn('refresh_token_reuse', { appId })
    }
    throw new ApiError('AUTH_REQUIRED', 'The session has expired. Please sign in again.')
}

export async function revokeRefreshToken(db: D1Database, appId: AppId, token: string, now: number): Promise<void> {
    const hash = await sha256Hex(token)
    await db.prepare(
        `UPDATE refresh_tokens SET revoked_at = ? WHERE app_id = ? AND token_hash = ? AND revoked_at IS NULL`,
    ).bind(now, appId, hash).run()
}
