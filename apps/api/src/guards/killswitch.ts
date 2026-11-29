import type { AppId } from '@truyen/shared'
import type { Env } from '../env.ts'
import { ApiError } from '@truyen/shared'
import { csvList, isEnabled } from '../env.ts'

/** Global stop (REMOTE_ENABLED) plus per-app stop (APP_ALLOWLIST). An empty allowlist pauses every app. */
export function assertRemoteEnabled(env: Env, appId: AppId): void {
    if (!isEnabled(env.REMOTE_ENABLED)) {
        throw new ApiError('REMOTE_PAUSED', 'The service is temporarily paused. Please try again later.')
    }
    if (!csvList(env.APP_ALLOWLIST).includes(appId)) {
        throw new ApiError('REMOTE_PAUSED', 'This app is temporarily paused. Please try again later.')
    }
}

export function requireDatabase(env: Env): D1Database {
    if (!env.DB) {
        throw new ApiError('REMOTE_PAUSED', 'Storage is not configured')
    }
    return env.DB
}

export function requireBucket(env: Env): R2Bucket {
    if (!env.CHAPTERS) {
        throw new ApiError('REMOTE_PAUSED', 'Chapter storage is not configured')
    }
    return env.CHAPTERS
}
