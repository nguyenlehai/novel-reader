import type { AuthTokens } from '@truyen/shared'
import { ApiError } from '@truyen/shared'
import { createCookie } from 'react-router'
import { apiFetch } from './api.server'

const ACCESS_MAX_AGE = 15 * 60
const REFRESH_MAX_AGE = 30 * 24 * 60 * 60
const DEV_SECRET = 'dev-only-cookie-secret-change-me-0000'

function cookieSecrets(): string[] {
    const secret = process.env.COOKIE_SECRET?.trim()
    if (secret && secret.length >= 32) {
        return [secret]
    }
    if (process.env.NODE_ENV === 'production' && process.env.API_BASE_URL && process.env.API_BASE_URL !== 'DISABLED') {
        throw new Error('COOKIE_SECRET (>= 32 chars) is required in production when the API is enabled')
    }
    return [DEV_SECRET]
}

function makeCookie(name: string, maxAge: number) {
    return createCookie(name, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
        maxAge,
        secrets: cookieSecrets(),
    })
}

const accessCookie = makeCookie('tt_at', ACCESS_MAX_AGE)
const refreshCookie = makeCookie('tt_rt', REFRESH_MAX_AGE)

export type SessionTokens = {
    accessToken: string | null
    refreshToken: string | null
}

export async function readTokens(request: Request): Promise<SessionTokens> {
    const header = request.headers.get('cookie')
    const [accessToken, refreshToken] = await Promise.all([
        accessCookie.parse(header) as Promise<string | null>,
        refreshCookie.parse(header) as Promise<string | null>,
    ])
    return {
        accessToken: typeof accessToken === 'string' ? accessToken : null,
        refreshToken: typeof refreshToken === 'string' ? refreshToken : null,
    }
}

export async function commitTokens(tokens: Pick<AuthTokens, 'accessToken' | 'refreshToken'>): Promise<Headers> {
    const headers = new Headers()
    headers.append('set-cookie', await accessCookie.serialize(tokens.accessToken))
    headers.append('set-cookie', await refreshCookie.serialize(tokens.refreshToken))
    return headers
}

export async function clearTokens(): Promise<Headers> {
    const headers = new Headers()
    headers.append('set-cookie', await accessCookie.serialize('', { maxAge: 0 }))
    headers.append('set-cookie', await refreshCookie.serialize('', { maxAge: 0 }))
    return headers
}

export type AuthedResult<T> = {
    data: T
    headers: Headers
}

/**
 * Runs an authenticated API call. On an expired access token it refreshes once,
 * retries, and returns the new cookies so the caller can forward them.
 */
export async function withAuth<T>(
    request: Request,
    call: (token: string) => Promise<T>,
): Promise<AuthedResult<T>> {
    const tokens = await readTokens(request)
    if (tokens.accessToken) {
        try {
            return { data: await call(tokens.accessToken), headers: new Headers() }
        }
        catch (error: unknown) {
            if (!(error instanceof ApiError) || error.code !== 'AUTH_REQUIRED') {
                throw error
            }
        }
    }
    if (!tokens.refreshToken) {
        throw new ApiError('AUTH_REQUIRED', 'Sign-in required')
    }
    const refreshed = await apiFetch<AuthTokens>('auth/refresh', {
        method: 'POST',
        body: { refreshToken: tokens.refreshToken },
    })
    const headers = await commitTokens(refreshed)
    return { data: await call(refreshed.accessToken), headers }
}

export async function hasSession(request: Request): Promise<boolean> {
    const tokens = await readTokens(request)
    return Boolean(tokens.accessToken || tokens.refreshToken)
}
