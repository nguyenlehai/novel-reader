import type { AppId, UserProfile, UserRole } from '@truyen/shared'
import type { GoogleIdentity } from '../auth/google.ts'
import { randomId } from '../lib/crypto.ts'

export type UserRow = {
    user_id: string
    email: string
    display_name: string
    avatar_url: string
    role: UserRole
    reading_seconds: number
    deleted_at: number | null
}

const USER_COLUMNS = 'user_id, email, display_name, avatar_url, role, reading_seconds, deleted_at'

export function toProfile(appId: AppId, row: UserRow): UserProfile {
    return {
        userId: row.user_id,
        appId,
        displayName: row.display_name,
        email: row.email,
        avatarUrl: row.avatar_url,
        role: row.role,
        readingSeconds: row.reading_seconds,
    }
}

function displayNameFor(identity: GoogleIdentity): string {
    const fallback = identity.email.split('@')[0] ?? 'Reader'
    return (identity.name || fallback).slice(0, 80)
}

/** Creates or refreshes the (app, google, sub) user. Role follows ADMIN_EMAILS on every sign-in. */
export async function upsertGoogleUser(
    db: D1Database,
    appId: AppId,
    identity: GoogleIdentity,
    role: UserRole,
    now: number,
): Promise<UserRow> {
    const row = await db.prepare(
        `INSERT INTO users (app_id, user_id, provider, provider_sub, email, display_name, avatar_url, role,
                            reading_seconds, created_at, updated_at)
         VALUES (?, ?, 'google', ?, ?, ?, ?, ?, 0, ?, ?)
         ON CONFLICT (app_id, provider, provider_sub) DO UPDATE SET
           email = excluded.email, display_name = excluded.display_name, avatar_url = excluded.avatar_url,
           role = excluded.role, updated_at = excluded.updated_at
         RETURNING ${USER_COLUMNS}`,
    ).bind(appId, randomId(), identity.sub, identity.email, displayNameFor(identity), identity.picture, role, now, now).first<UserRow>()
    if (!row) {
        throw new Error('User upsert returned no row')
    }
    return row
}

export async function findUser(db: D1Database, appId: AppId, userId: string): Promise<UserRow | null> {
    return db.prepare(
        `SELECT ${USER_COLUMNS} FROM users WHERE app_id = ? AND user_id = ? AND deleted_at IS NULL`,
    ).bind(appId, userId).first<UserRow>()
}

/**
 * Adds reading time, never more than the wall-clock time elapsed since the last report,
 * so parallel tabs or replayed requests cannot inflate the realm.
 */
export async function addReadingSeconds(
    db: D1Database,
    appId: AppId,
    userId: string,
    seconds: number,
    now: number,
): Promise<number | null> {
    const row = await db.prepare(
        `UPDATE users SET
           reading_seconds = reading_seconds + MIN(?, MAX(0, (? - COALESCE(reading_updated_at, 0)) / 1000)),
           reading_updated_at = ?, updated_at = ?
         WHERE app_id = ? AND user_id = ? AND deleted_at IS NULL
         RETURNING reading_seconds`,
    ).bind(seconds, now, now, now, appId, userId).first<{ reading_seconds: number }>()
    return row ? row.reading_seconds : null
}
