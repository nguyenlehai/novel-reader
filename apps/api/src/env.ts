import type { AppId } from '@truyen/shared'

/** Worker bindings, vars and secrets. Every value is optional so a missing one degrades instead of crashing. */
export type Env = {
    DB?: D1Database
    CHAPTERS?: R2Bucket
    REMOTE_ENABLED?: string
    APP_ALLOWLIST?: string
    ALLOWED_ORIGINS?: string
    RATE_LIMIT_MAX_REQUESTS?: string
    RATE_LIMIT_MAX_WRITES?: string
    AUTH_JWT_SECRET?: string
    GOOGLE_CLIENT_IDS?: string
    ADMIN_EMAILS?: string
    WEB_BASE_URL?: string
    SANDBOX_PAYMENTS?: string
    PAYOS_CLIENT_ID?: string
    PAYOS_API_KEY?: string
    PAYOS_CHECKSUM_KEY?: string
    LEMONSQUEEZY_API_KEY?: string
    LEMONSQUEEZY_STORE_ID?: string
    LEMONSQUEEZY_VARIANTS?: string
    LEMONSQUEEZY_WEBHOOK_SECRET?: string
    LEMONSQUEEZY_TEST_MODE?: string
    META_PIXEL_ID?: string
    META_CAPI_TOKEN?: string
    META_GRAPH_VERSION?: string
}

const APP_ENTRY = /^([a-z0-9-]+)=(.*)$/

export function isEnabled(value: string | undefined): boolean {
    return value === '1' || value === 'true' || value === 'on'
}

export function positiveInt(value: string | undefined, fallback: number): number {
    const parsed = Number(value)
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback
}

export function csvList(value: string | undefined): string[] {
    return (value ?? '')
        .split(',')
        .map(entry => entry.trim())
        .filter(Boolean)
}

/**
 * Reads "truyen-vn=a,novel-us=b,plain" style lists. Entries prefixed with an app id
 * apply to that app only; entries without a prefix apply to every app.
 */
export function perAppList(value: string | undefined, appId: AppId): string[] {
    return csvList(value).flatMap((entry) => {
        const match = APP_ENTRY.exec(entry)
        if (!match) {
            return [entry]
        }
        const scoped = (match[2] ?? '').trim()
        return match[1] === appId && scoped ? [scoped] : []
    })
}

export function perAppValue(value: string | undefined, appId: AppId): string | null {
    return perAppList(value, appId)[0] ?? null
}

/** Parses "key=value,key=value" into a read-only map. */
export function keyValueMap(value: string | undefined): ReadonlyMap<string, string> {
    const pairs = csvList(value).flatMap((entry) => {
        const index = entry.indexOf('=')
        if (index <= 0) {
            return []
        }
        const pair: [string, string] = [entry.slice(0, index).trim(), entry.slice(index + 1).trim()]
        return [pair]
    })
    return new Map(pairs)
}
