import type { AppId } from '@truyen/shared'
import type { Logger } from '../log.ts'
import { ApiError } from '@truyen/shared'
import { randomId } from '../lib/crypto.ts'
import { MINUTE_MS } from '../lib/time.ts'
import { errorMessage } from '../log.ts'

const KEY_PATTERN = /^[\w.:-]{8,128}$/
const IN_FLIGHT_MS = MINUTE_MS

export type IdempotentCall = {
    db: D1Database
    appId: AppId
    userId: string
    key: string
    scope: string
    requestHash: string
    now: number
    logger: Logger
}

type KeyRow = {
    scope: string
    request_hash: string
    response_json: string | null
    created_at: number
}

export function requireIdempotencyKey(request: Request): string {
    const key = request.headers.get('Idempotency-Key')?.trim() ?? ''
    if (!KEY_PATTERN.test(key)) {
        throw new ApiError('VALIDATION', 'Idempotency-Key header is required (8-128 characters: letters, digits, . _ : -)')
    }
    return key
}

async function findKey(call: IdempotentCall): Promise<KeyRow | null> {
    return call.db.prepare(
        `SELECT scope, request_hash, response_json, created_at FROM idempotency_keys
          WHERE app_id = ? AND user_id = ? AND idempotency_key = ?`,
    ).bind(call.appId, call.userId, call.key).first<KeyRow>()
}

/** Inserts the marker, or takes over a stale unfinished one. Returns false when another request owns it. */
async function claimKey(call: IdempotentCall, nonce: string): Promise<boolean> {
    const result = await call.db.prepare(
        `INSERT INTO idempotency_keys
           (app_id, user_id, idempotency_key, scope, request_hash, nonce, response_json, created_at, completed_at)
         VALUES (?, ?, ?, ?, ?, ?, NULL, ?, NULL)
         ON CONFLICT (app_id, user_id, idempotency_key) DO UPDATE SET
           nonce = excluded.nonce, created_at = excluded.created_at
         WHERE idempotency_keys.response_json IS NULL
           AND idempotency_keys.scope = excluded.scope
           AND idempotency_keys.request_hash = excluded.request_hash
           AND idempotency_keys.created_at < ?`,
    ).bind(call.appId, call.userId, call.key, call.scope, call.requestHash, nonce, call.now, call.now - IN_FLIGHT_MS).run()
    return result.meta.changes > 0
}

async function completeKey(call: IdempotentCall, nonce: string, response: unknown): Promise<void> {
    await call.db.prepare(
        `UPDATE idempotency_keys SET response_json = ?, completed_at = ?
          WHERE app_id = ? AND user_id = ? AND idempotency_key = ? AND nonce = ?`,
    ).bind(JSON.stringify(response), call.now, call.appId, call.userId, call.key, nonce).run()
}

async function releaseKey(call: IdempotentCall, nonce: string): Promise<void> {
    try {
        await call.db.prepare(
            `DELETE FROM idempotency_keys
              WHERE app_id = ? AND user_id = ? AND idempotency_key = ? AND nonce = ? AND response_json IS NULL`,
        ).bind(call.appId, call.userId, call.key, nonce).run()
    }
    catch (error) {
        call.logger.error('idempotency_release_failed', { appId: call.appId, scope: call.scope, message: errorMessage(error) })
    }
}

function replayOrReject<T>(row: KeyRow, call: IdempotentCall): T | null {
    if (row.scope !== call.scope || row.request_hash !== call.requestHash) {
        throw new ApiError('CONFLICT', 'This Idempotency-Key was already used for a different request')
    }
    if (row.response_json !== null) {
        return JSON.parse(row.response_json) as T
    }
    if (row.created_at >= call.now - IN_FLIGHT_MS) {
        throw new ApiError('CONFLICT', 'A request with this Idempotency-Key is still in progress')
    }
    return null
}

/**
 * Runs `operation` at most once per (app, user, key). A completed key replays the stored
 * response; a failed operation releases the key so the client may retry with it.
 */
export async function runIdempotent<T>(call: IdempotentCall, operation: () => Promise<T>): Promise<T> {
    const existing = await findKey(call)
    const replayed = existing ? replayOrReject<T>(existing, call) : null
    if (replayed !== null) {
        return replayed
    }
    const nonce = randomId()
    if (!(await claimKey(call, nonce))) {
        throw new ApiError('CONFLICT', 'A request with this Idempotency-Key is still in progress')
    }
    try {
        const response = await operation()
        await completeKey(call, nonce, response)
        return response
    }
    catch (error) {
        await releaseKey(call, nonce)
        throw error
    }
}
