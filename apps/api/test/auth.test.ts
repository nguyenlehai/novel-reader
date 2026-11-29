import type { AuthTokens, MePayload } from '@truyen/shared'
import assert from 'node:assert/strict'

import { describe, it } from 'node:test'
import { signAccessToken } from '../src/auth/jwt.ts'
import { base64UrlEncode, utf8 } from '../src/lib/crypto.ts'
import { signGoogleToken } from './helpers/google.ts'
import { createHarness, GOOGLE_CLIENTS, JWT_SECRET } from './helpers/harness.ts'

function segment(value: unknown): string {
    return base64UrlEncode(utf8(JSON.stringify(value)))
}

function googleClaims(nowMs: number, overrides: Record<string, unknown> = {}): Record<string, unknown> {
    const seconds = Math.floor(nowMs / 1000)
    return {
        iss: 'accounts.google.com',
        aud: GOOGLE_CLIENTS['truyen-vn'],
        sub: 'google-sub-9',
        email: 'Reader9@Example.test',
        email_verified: true,
        name: 'Reader Nine',
        iat: seconds,
        exp: seconds + 600,
        ...overrides,
    }
}

describe('access token checks (auth bypass)', () => {
    it('rejects a missing bearer token', async () => {
        const harness = createHarness()
        const result = await harness.call('GET', '/v1/truyen-vn/me')
        assert.equal(result.status, 401)
        assert.equal(result.error?.code, 'AUTH_REQUIRED')
    })

    it('rejects a token signed with another secret', async () => {
        const harness = createHarness()
        const token = await signAccessToken('another-secret-that-is-long-enough-123456', {
            userId: 'u1',
            appId: 'truyen-vn',
            role: 'admin',
        }, harness.now())
        const result = await harness.call('GET', '/v1/truyen-vn/me', { token })
        assert.equal(result.status, 401)
    })

    it('rejects an expired token', async () => {
        const harness = createHarness()
        const tokens = await harness.signIn('truyen-vn')
        harness.advance(16 * 60_000)
        const result = await harness.call('GET', '/v1/truyen-vn/me', { token: tokens.accessToken })
        assert.equal(result.status, 401)
        assert.equal(result.error?.code, 'AUTH_REQUIRED')
    })

    it('rejects alg=none and a tampered payload', async () => {
        const harness = createHarness()
        const tokens = await harness.signIn('truyen-vn')
        const claims = { sub: tokens.user.userId, app: 'truyen-vn', role: 'admin', exp: Math.floor(harness.now() / 1000) + 600 }
        const none = `${segment({ alg: 'none', typ: 'JWT' })}.${segment(claims)}.`
        const [header, , signature] = tokens.accessToken.split('.')
        const tampered = `${header}.${segment(claims)}.${signature}`
        for (const token of [none, tampered, 'not-a-jwt', `${tokens.accessToken}x`]) {
            const result = await harness.call('GET', '/v1/truyen-vn/me', { token })
            assert.equal(result.status, 401, token)
        }
    })

    it('binds the token to its app (no cross-tenant use)', async () => {
        const harness = createHarness()
        const tokens = await harness.signIn('truyen-vn')
        const result = await harness.call('GET', '/v1/novel-us/me', { token: tokens.accessToken })
        assert.equal(result.status, 401)
    })

    it('rejects an X-App-Id header that differs from the URL tenant', async () => {
        const harness = createHarness()
        const result = await harness.call('GET', '/v1/truyen-vn/health', { headers: { 'x-app-id': 'novel-us' } })
        assert.equal(result.status, 400)
        assert.equal(result.error?.code, 'VALIDATION')
    })

    it('treats the admin claim as insufficient without the database role', async () => {
        const harness = createHarness()
        const tokens = await harness.signIn('truyen-vn')
        const forged = await signAccessToken(JWT_SECRET, { userId: tokens.user.userId, appId: 'truyen-vn', role: 'admin' }, harness.now())
        const result = await harness.call('GET', '/v1/truyen-vn/admin/stories', { token: forged })
        assert.equal(result.status, 403)
    })
})

describe('google sign-in', () => {
    it('creates the user, returns tokens and the profile', async () => {
        const harness = createHarness()
        const idToken = await signGoogleToken(googleClaims(harness.now()))
        const result = await harness.call<AuthTokens>('POST', '/v1/truyen-vn/auth/google', { body: { idToken } })
        assert.equal(result.status, 200)
        assert.equal(result.data.user.email, 'reader9@example.test')
        assert.equal(result.data.user.role, 'reader')
        assert.equal(result.data.expiresIn, 900)
        const me = await harness.call<MePayload>('GET', '/v1/truyen-vn/me', { token: result.data.accessToken })
        assert.equal(me.status, 200)
        assert.equal(me.data.user.userId, result.data.user.userId)
        assert.deepEqual(me.data.wallet, { paid: 0, bonus: 0, total: 0 })
        assert.equal(me.data.realm.name, 'Phàm Nhân')
    })

    it('rejects a wrong audience, issuer, unverified email, unknown key and expiry', async () => {
        const harness = createHarness()
        const now = harness.now()
        const cases = [
            await signGoogleToken(googleClaims(now, { aud: GOOGLE_CLIENTS['novel-us'] })),
            await signGoogleToken(googleClaims(now, { iss: 'https://evil.example' })),
            await signGoogleToken(googleClaims(now, { email_verified: false })),
            await signGoogleToken(googleClaims(now, { exp: Math.floor(now / 1000) - 1 })),
            await signGoogleToken(googleClaims(now), { foreignKey: true }),
            await signGoogleToken(googleClaims(now), { kid: 'unknown-kid' }),
        ]
        for (const idToken of cases) {
            const result = await harness.call('POST', '/v1/truyen-vn/auth/google', { body: { idToken } })
            assert.equal(result.status, 401)
            assert.equal(result.error?.code, 'AUTH_REQUIRED')
        }
    })

    it('grants the admin role from ADMIN_EMAILS of that app only', async () => {
        const harness = createHarness()
        const vn = await harness.signIn('truyen-vn', { email: 'editor@truyentien.test', sub: 'ed-1' })
        const us = await harness.signIn('novel-us', { email: 'editor@truyentien.test', sub: 'ed-1' })
        assert.equal(vn.user.role, 'admin')
        assert.equal(us.user.role, 'reader')
        assert.notEqual(vn.user.userId, us.user.userId)
    })
})

describe('refresh tokens', () => {
    it('rotates on every refresh and revokes all sessions when an old token is replayed', async () => {
        const harness = createHarness()
        const first = await harness.signIn('truyen-vn')
        const second = await harness.call<AuthTokens>('POST', '/v1/truyen-vn/auth/refresh', {
            body: { refreshToken: first.refreshToken },
        })
        assert.equal(second.status, 200)
        assert.notEqual(second.data.refreshToken, first.refreshToken)

        const replay = await harness.call('POST', '/v1/truyen-vn/auth/refresh', { body: { refreshToken: first.refreshToken } })
        assert.equal(replay.status, 401)
        const afterTheft = await harness.call('POST', '/v1/truyen-vn/auth/refresh', {
            body: { refreshToken: second.data.refreshToken },
        })
        assert.equal(afterTheft.status, 401)
        const stored = harness.d1.query('SELECT token_hash FROM refresh_tokens')
        assert.ok(stored.every(row => String(row.token_hash).length === 64), 'only hashes are stored')
    })

    it('cannot refresh a token of another app and logout revokes', async () => {
        const harness = createHarness()
        const session = await harness.signIn('truyen-vn')
        const crossApp = await harness.call('POST', '/v1/novel-us/auth/refresh', { body: { refreshToken: session.refreshToken } })
        assert.equal(crossApp.status, 401)
        const logout = await harness.call('POST', '/v1/truyen-vn/auth/logout', { body: { refreshToken: session.refreshToken } })
        assert.equal(logout.status, 200)
        const refresh = await harness.call('POST', '/v1/truyen-vn/auth/refresh', { body: { refreshToken: session.refreshToken } })
        assert.equal(refresh.status, 401)
    })

    it('expires refresh tokens after 30 days', async () => {
        const harness = createHarness()
        const session = await harness.signIn('novel-us')
        harness.advance(31 * 86_400_000)
        const refresh = await harness.call('POST', '/v1/novel-us/auth/refresh', { body: { refreshToken: session.refreshToken } })
        assert.equal(refresh.status, 401)
    })
})
