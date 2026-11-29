import type { AppId } from '@truyen/shared'
import type { Session } from '../context.ts'
import type { Env } from '../env.ts'
import { ApiError } from '@truyen/shared'
import { positiveInt } from '../env.ts'
import { MINUTE_MS } from '../lib/time.ts'

const DEFAULT_MAX_REQUESTS = 120
const DEFAULT_MAX_WRITES = 60
const MAX_SCOPE_LENGTH = 200

export function budgetScope(appId: AppId, session: Session | null, request: Request): string {
    if (session) {
        return `${appId}:u:${session.userId}`.slice(0, MAX_SCOPE_LENGTH)
    }
    const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown'
    return `${appId}:ip:${ip}`.slice(0, MAX_SCOPE_LENGTH)
}

/**
 * Minute-window budget per (app, user|ip). The upsert refuses to count past the cap,
 * so `changes === 0` means the window is exhausted.
 */
export async function consumeBudget(
    db: D1Database,
    env: Env,
    scopeKey: string,
    writes: number,
    now: number,
): Promise<void> {
    const maxRequests = positiveInt(env.RATE_LIMIT_MAX_REQUESTS, DEFAULT_MAX_REQUESTS)
    const maxWrites = positiveInt(env.RATE_LIMIT_MAX_WRITES, DEFAULT_MAX_WRITES)
    if (writes > maxWrites) {
        throw new ApiError('RATE_LIMITED', 'Request exceeds the write budget')
    }
    const windowStart = Math.floor(now / MINUTE_MS) * MINUTE_MS
    const result = await db.prepare(
        `INSERT INTO budget_counters (scope_key, window_start, request_count, write_count)
         VALUES (?, ?, 1, ?)
         ON CONFLICT (scope_key, window_start) DO UPDATE SET
           request_count = budget_counters.request_count + 1,
           write_count = budget_counters.write_count + excluded.write_count
         WHERE budget_counters.request_count < ?
           AND budget_counters.write_count + excluded.write_count <= ?`,
    ).bind(scopeKey, windowStart, writes, maxRequests, maxWrites).run()
    if (result.meta.changes === 0) {
        throw new ApiError('RATE_LIMITED', 'Too many requests. Please slow down and try again shortly.')
    }
}
