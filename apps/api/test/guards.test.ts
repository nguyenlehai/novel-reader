import assert from 'node:assert/strict'

import { describe, it } from 'node:test'
import { createHarness } from './helpers/harness.ts'
import { grant, seedStory } from './helpers/seed.ts'

/** Only the in-statement VALUES union, constant rows and json_each may be scanned. */
const ALLOWED_SCANS = /^SCAN (?:v\b|CONSTANT ROW|json_each\b)/

const TENANT_TABLES = [
    'stories',
    'chapters',
    'users',
    'refresh_tokens',
    'wallet_ledger',
    'unlocks',
    'free_passes',
    'memberships',
    'library',
    'comments',
    'orders',
    'payment_events',
    'idempotency_keys',
]

describe('kill switch', () => {
    it('pauses everything with REMOTE_ENABLED=0 (503 + Retry-After)', async () => {
        const harness = createHarness({ env: { REMOTE_ENABLED: '0' } })
        const result = await harness.call('GET', '/v1/truyen-vn/catalog/home')
        assert.equal(result.status, 503)
        assert.equal(result.error?.code, 'REMOTE_PAUSED')
        assert.equal(result.headers.get('retry-after'), '60')
        assert.equal(harness.d1.executed.length, 0, 'no D1 work while paused')
    })

    it('pauses a single app missing from APP_ALLOWLIST', async () => {
        const harness = createHarness({ env: { APP_ALLOWLIST: 'novel-us' } })
        assert.equal((await harness.call('GET', '/v1/truyen-vn/health')).status, 503)
        assert.equal((await harness.call('GET', '/v1/novel-us/health')).status, 200)
    })

    it('pauses when bindings are missing', async () => {
        const harness = createHarness({ env: { DB: undefined } })
        const result = await harness.call('GET', '/v1/novel-us/catalog/home')
        assert.equal(result.status, 503)
        assert.equal(result.error?.code, 'REMOTE_PAUSED')
    })
})

describe('budget', () => {
    it('returns 429 once the per-minute request budget is spent and resets next minute', async () => {
        const harness = createHarness({ env: { RATE_LIMIT_MAX_REQUESTS: '2' } })
        const hit = () => harness.call('GET', '/v1/truyen-vn/catalog/home')
        assert.equal((await hit()).status, 200)
        assert.equal((await hit()).status, 200)
        const limited = await hit()
        assert.equal(limited.status, 429)
        assert.equal(limited.error?.code, 'RATE_LIMITED')
        harness.advance(60_000)
        assert.equal((await hit()).status, 200)
    })

    it('counts budgets per user, not globally', async () => {
        const harness = createHarness({ env: { RATE_LIMIT_MAX_REQUESTS: '3' } })
        const first = await harness.signIn('novel-us', { sub: 'a', email: 'a@example.test' })
        const second = await harness.signIn('novel-us', { sub: 'b', email: 'b@example.test' })
        const me = (token: string) => harness.call('GET', '/v1/novel-us/me', { token })
        assert.equal((await me(first.accessToken)).status, 200)
        assert.equal((await me(first.accessToken)).status, 200)
        assert.equal((await me(first.accessToken)).status, 200)
        assert.equal((await me(first.accessToken)).status, 429)
        assert.equal((await me(second.accessToken)).status, 200)
    })

    it('rejects request bodies above 256 KB', async () => {
        const harness = createHarness()
        const result = await harness.call('POST', '/v1/truyen-vn/auth/google', { rawBody: `{"idToken":"${'a'.repeat(300_000)}"}` })
        assert.equal(result.status, 413)
    })
})

describe('query discipline', () => {
    it('scopes every tenant query by app_id and never full-scans a table', async () => {
        const harness = createHarness()
        seedStory(harness, 'truyen-vn', { slug: 'chi-muc', freeChapters: 1, chapters: 3 })
        const tokens = await harness.signIn('truyen-vn')
        grant(harness, 'truyen-vn', tokens.user.userId, 'paid', 20)
        const token = tokens.accessToken
        await harness.call('GET', '/v1/truyen-vn/catalog/home')
        await harness.call('GET', '/v1/truyen-vn/catalog/stories?q=chi&genre=tien-hiep&sort=rating')
        await harness.call('GET', '/v1/truyen-vn/catalog/stories/chi-muc/chapters/2')
        await harness.call('GET', '/v1/truyen-vn/catalog/stories/chi-muc/comments')
        await harness.call('GET', '/v1/truyen-vn/me', { token })
        await harness.call('POST', '/v1/truyen-vn/me/unlock', { token, idempotencyKey: 'plan-key-001', body: { slug: 'chi-muc', chapterNo: 2, method: 'coins' } })
        await harness.call('POST', '/v1/truyen-vn/me/unlock', { token, idempotencyKey: 'plan-key-002', body: { slug: 'chi-muc', chapterNo: 3, method: 'free_pass' } })
        await harness.call('POST', '/v1/truyen-vn/me/checkin', { token })
        await harness.call('PUT', '/v1/truyen-vn/me/library/chi-muc', { token, body: { lastChapterNo: 2 } })
        await harness.call('GET', '/v1/truyen-vn/me/library', { token })
        await harness.call('POST', '/v1/truyen-vn/auth/refresh', { body: { refreshToken: tokens.refreshToken } })
        const checkout = await harness.call<{ orderId: string }>('POST', '/v1/truyen-vn/me/checkout', { token, idempotencyKey: 'plan-key-003', body: { productId: 'vn-10k' } })
        await harness.call('POST', '/v1/truyen-vn/me/sandbox/complete', { token, body: { orderId: checkout.data.orderId } })

        const tenantStatements = harness.d1.executed.filter(statement =>
            TENANT_TABLES.some(table => new RegExp(`\\b${table}\\b`).test(statement.sql)))
        assert.ok(tenantStatements.length > 30)
        const unscoped = tenantStatements.filter(statement => !/\bapp_id\b/.test(statement.sql))
        assert.deepEqual(unscoped.map(statement => statement.sql), [])

        const fullScans = tenantStatements.flatMap((statement) => {
            const plan = harness.d1.query(`EXPLAIN QUERY PLAN ${statement.sql}`, ...statement.params)
            return plan
                .map(row => String(row.detail))
                .filter(detail => detail.startsWith('SCAN ') && !ALLOWED_SCANS.test(detail))
                .map(detail => `${detail} :: ${statement.sql.replace(/\s+/g, ' ').slice(0, 120)}`)
        })
        assert.deepEqual(fullScans, [])
    })
})
