import type { AppId, UserRole } from '@truyen/shared'
import { ApiError, isAppId } from '@truyen/shared'
import { base64UrlDecode, base64UrlEncode, hmacKey, utf8, utf8Decode } from '../lib/crypto.ts'

export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60
export const MIN_SECRET_LENGTH = 32

export type AccessClaims = {
    sub: string
    app: AppId
    role: UserRole
    iat: number
    exp: number
}

type UnknownRecord = Record<string, unknown>

function isRecord(value: unknown): value is UnknownRecord {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function decodeJsonSegment(segment: string): UnknownRecord {
    const parsed: unknown = JSON.parse(utf8Decode(base64UrlDecode(segment)))
    if (!isRecord(parsed)) {
        throw new Error('Token segment is not an object')
    }
    return parsed
}

function encodeJsonSegment(value: unknown): string {
    return base64UrlEncode(utf8(JSON.stringify(value)))
}

export function requireJwtSecret(secret: string | undefined): string {
    if (!secret || secret.length < MIN_SECRET_LENGTH) {
        throw new ApiError('REMOTE_PAUSED', 'Sign-in is not configured')
    }
    return secret
}

export async function signAccessToken(
    secret: string,
    subject: { userId: string, appId: AppId, role: UserRole },
    nowMs: number,
): Promise<string> {
    const iat = Math.floor(nowMs / 1000)
    const claims: AccessClaims = {
        sub: subject.userId,
        app: subject.appId,
        role: subject.role,
        iat,
        exp: iat + ACCESS_TOKEN_TTL_SECONDS,
    }
    const input = `${encodeJsonSegment({ alg: 'HS256', typ: 'JWT' })}.${encodeJsonSegment(claims)}`
    const key = await hmacKey(secret, 'sign')
    const signature = new Uint8Array(await crypto.subtle.sign('HMAC', key, utf8(input)))
    return `${input}.${base64UrlEncode(signature)}`
}

function readClaims(claims: UnknownRecord, nowSeconds: number): AccessClaims {
    const { sub, app, role, iat, exp, nbf } = claims
    if (typeof sub !== 'string' || !sub || sub.length > 100) {
        throw new Error('Invalid subject')
    }
    if (!isAppId(app) || (role !== 'reader' && role !== 'admin')) {
        throw new Error('Invalid tenant or role')
    }
    if (typeof exp !== 'number' || exp <= nowSeconds) {
        throw new Error('Expired token')
    }
    if (typeof nbf === 'number' && nbf > nowSeconds) {
        throw new Error('Token not yet valid')
    }
    return { sub, app, role, iat: typeof iat === 'number' ? iat : 0, exp }
}

async function verifyOrThrow(secret: string, token: string, nowMs: number): Promise<AccessClaims> {
    const parts = token.split('.')
    if (parts.length !== 3) {
        throw new Error('Malformed token')
    }
    const [headerPart = '', payloadPart = '', signaturePart = ''] = parts
    const header = decodeJsonSegment(headerPart)
    if (header.alg !== 'HS256' || (header.typ !== undefined && header.typ !== 'JWT')) {
        throw new Error('Unsupported token algorithm')
    }
    const key = await hmacKey(secret, 'verify')
    const valid = await crypto.subtle.verify(
        'HMAC',
        key,
        base64UrlDecode(signaturePart),
        utf8(`${headerPart}.${payloadPart}`),
    )
    if (!valid) {
        throw new Error('Bad signature')
    }
    return readClaims(decodeJsonSegment(payloadPart), Math.floor(nowMs / 1000))
}

/** Verifies an HS256 access token. Any failure (alg none, bad signature, expiry) is AUTH_REQUIRED. */
export async function verifyAccessToken(secret: string, token: string, nowMs: number): Promise<AccessClaims> {
    try {
        return await verifyOrThrow(secret, token, nowMs)
    }
    catch {
        throw new ApiError('AUTH_REQUIRED', 'The access token is invalid or expired')
    }
}
