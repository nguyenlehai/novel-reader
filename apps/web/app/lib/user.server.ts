import type { MePayload } from '@truyen/shared'
import type { PublicEnv } from './public-env'
import { ApiError } from '@truyen/shared'
import { apiEnabled, apiFetch, isUnavailable } from './api.server'
import { clearTokens, hasSession, withAuth } from './session.server'

function env(name: string): string {
    return process.env[name]?.trim() ?? ''
}

export function publicEnv(): PublicEnv {
    return {
        googleClientId: env('GOOGLE_CLIENT_ID'),
        adsenseClient: env('ADSENSE_CLIENT'),
        ga4Id: env('GA4_ID'),
        metaPixelId: env('META_PIXEL_ID'),
        tiktokPixelId: env('TIKTOK_PIXEL_ID'),
        siteUrl: env('SITE_URL') || 'http://localhost:5173',
        apiEnabled: apiEnabled(),
    }
}

export type MeResult = {
    me: MePayload | null
    headers: Headers
}

/** Loads the signed-in reader; never throws so pages keep rendering when the API is down. */
export async function loadMe(request: Request): Promise<MeResult> {
    if (!apiEnabled() || !(await hasSession(request))) {
        return { me: null, headers: new Headers() }
    }
    try {
        const { data, headers } = await withAuth(request, token => apiFetch<MePayload>('me', { token }))
        return { me: data, headers }
    }
    catch (error: unknown) {
        if (error instanceof ApiError && error.code === 'AUTH_REQUIRED') {
            return { me: null, headers: await clearTokens() }
        }
        if (!isUnavailable(error)) {
            console.error(JSON.stringify({ event: 'load_me_failed', message: String(error) }))
        }
        return { me: null, headers: new Headers() }
    }
}

export function isPaying(me: MePayload | null): boolean {
    if (!me) {
        return false
    }
    return me.membership?.status === 'active' || me.wallet.paid > 0
}
