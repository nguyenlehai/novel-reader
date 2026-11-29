import type { FetchFn, JwksProvider } from '../context.ts'
import { ApiError } from '@truyen/shared'
import { base64UrlDecode, utf8 } from '../lib/crypto.ts'
import { HOUR_MS, MINUTE_MS } from '../lib/time.ts'
import { decodeJsonSegment } from './jwt.ts'

export const GOOGLE_JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs'
const GOOGLE_ISSUERS: ReadonlySet<unknown> = new Set(['accounts.google.com', 'https://accounts.google.com'])
const CLOCK_SKEW_SECONDS = 300
const JWKS_TIMEOUT_MS = 5000
const MIN_FORCED_REFRESH_GAP_MS = MINUTE_MS

export type GoogleIdentity = {
    sub: string
    email: string
    name: string
    picture: string
}

type GoogleJwk = JsonWebKey & { kid: string }

function parseJwks(body: unknown): GoogleJwk[] {
    const keys = typeof body === 'object' && body !== null && 'keys' in body ? body.keys : null
    if (!Array.isArray(keys)) {
        throw new TypeError('JWKS response has no keys')
    }
    return keys.flatMap((key: unknown) => {
        if (typeof key !== 'object' || key === null) {
            return []
        }
        const { kid, kty, n, e } = key as Record<string, unknown>
        if (typeof kid !== 'string' || kty !== 'RSA' || typeof n !== 'string' || typeof e !== 'string') {
            return []
        }
        const jwk: GoogleJwk = { kid, kty, n, e, alg: 'RS256', ext: true }
        return [jwk]
    })
}

function maxAgeMs(cacheControl: string | null): number {
    const match = /max-age=(\d+)/.exec(cacheControl ?? '')
    const seconds = match ? Number(match[1]) : 3600
    return Math.min(24 * HOUR_MS, Math.max(MINUTE_MS, seconds * 1000))
}

/** Fetches Google's JWKS and caches it in isolate memory for the advertised max-age. */
export function createGoogleJwks(fetchFn: FetchFn, now: () => number): JwksProvider {
    let cache: { keys: readonly JsonWebKey[], expiresAt: number } | null = null
    let lastForcedAt = 0
    return async (forceRefresh) => {
        const forced = forceRefresh && now() - lastForcedAt > MIN_FORCED_REFRESH_GAP_MS
        if (cache && cache.expiresAt > now() && !forced) {
            return cache.keys
        }
        lastForcedAt = forced ? now() : lastForcedAt
        const response = await fetchFn(GOOGLE_JWKS_URL, { signal: AbortSignal.timeout(JWKS_TIMEOUT_MS) })
        if (!response.ok) {
            throw new Error(`Google JWKS request failed with ${response.status}`)
        }
        const keys = parseJwks(await response.json())
        cache = { keys, expiresAt: now() + maxAgeMs(response.headers.get('cache-control')) }
        return keys
    }
}

async function findKey(jwks: JwksProvider, kid: string): Promise<JsonWebKey> {
    const match = (keys: readonly JsonWebKey[]) => keys.find(key => (key as Partial<GoogleJwk>).kid === kid)
    try {
        const cached = match(await jwks(false))
        const key = cached ?? match(await jwks(true))
        if (!key) {
            throw new ApiError('AUTH_REQUIRED', 'Google sign-in could not be verified')
        }
        return key
    }
    catch (error) {
        if (error instanceof ApiError) {
            throw error
        }
        throw new ApiError('SERVER', 'Google sign-in is temporarily unavailable', 503)
    }
}

function readIdentity(claims: Record<string, unknown>, audiences: readonly string[], nowMs: number): GoogleIdentity {
    const nowSeconds = Math.floor(nowMs / 1000)
    const { iss, aud, exp, iat, sub, email, email_verified: verified, name, picture } = claims
    const audList = Array.isArray(aud) ? aud : [aud]
    if (!GOOGLE_ISSUERS.has(iss) || !audList.some(value => typeof value === 'string' && audiences.includes(value))) {
        throw new Error('Wrong issuer or audience')
    }
    if (typeof exp !== 'number' || exp <= nowSeconds) {
        throw new Error('Expired ID token')
    }
    if (typeof iat === 'number' && iat > nowSeconds + CLOCK_SKEW_SECONDS) {
        throw new Error('ID token issued in the future')
    }
    if (typeof sub !== 'string' || !sub || typeof email !== 'string' || (verified !== true && verified !== 'true')) {
        throw new Error('Missing subject or unverified email')
    }
    return {
        sub,
        email: email.toLowerCase(),
        name: typeof name === 'string' ? name.slice(0, 80) : '',
        picture: typeof picture === 'string' ? picture.slice(0, 500) : '',
    }
}

async function verifySignature(token: string, key: JsonWebKey): Promise<void> {
    const [headerPart = '', payloadPart = '', signaturePart = ''] = token.split('.')
    const algorithm = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }
    const jwk: JsonWebKey = { kty: key.kty, n: key.n, e: key.e, alg: 'RS256', ext: true }
    const publicKey = await crypto.subtle.importKey('jwk', jwk, algorithm, false, ['verify'])
    const valid = await crypto.subtle.verify(
        'RSASSA-PKCS1-v1_5',
        publicKey,
        base64UrlDecode(signaturePart),
        utf8(`${headerPart}.${payloadPart}`),
    )
    if (!valid) {
        throw new Error('Bad ID token signature')
    }
}

function readHeader(token: string): { kid: string } {
    const parts = token.split('.')
    const header = parts.length === 3 ? decodeJsonSegment(parts[0] ?? '') : null
    if (!header || header.alg !== 'RS256' || typeof header.kid !== 'string') {
        throw new Error('Unsupported ID token header')
    }
    return { kid: header.kid }
}

/** Verifies a Google ID token (RS256 via JWKS, iss, aud, exp, email_verified). */
export async function verifyGoogleIdToken(
    idToken: string,
    options: { audiences: readonly string[], jwks: JwksProvider, nowMs: number },
): Promise<GoogleIdentity> {
    const header = (() => {
        try {
            return readHeader(idToken)
        }
        catch {
            throw new ApiError('AUTH_REQUIRED', 'Google sign-in could not be verified')
        }
    })()
    const key = await findKey(options.jwks, header.kid)
    try {
        await verifySignature(idToken, key)
        const [, payloadPart = ''] = idToken.split('.')
        return readIdentity(decodeJsonSegment(payloadPart), options.audiences, options.nowMs)
    }
    catch {
        throw new ApiError('AUTH_REQUIRED', 'Google sign-in could not be verified')
    }
}
