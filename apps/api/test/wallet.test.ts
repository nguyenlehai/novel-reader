import type { ChapterPayload, CheckinResult, MarketConfig, MePayload, UnlockResult } from '@truyen/shared'
import assert from 'node:assert/strict'

import { describe, it } from 'node:test'
import { marketForApp, MARKETS } from '@truyen/shared'
import { createHarness } from './helpers/harness.ts'
import { activateMembership, grant, seedStory } from './helpers/seed.ts'

const VN_UNLOCK = '/v1/truyen-vn/me/unlock'

function ledgerRows(harness: ReturnType<typeof createHarness>, userId: string) {
    return harness.d1.query(
        `SELECT bucket, amount, kind FROM wallet_ledger WHERE app_id = 'truyen-vn' AND user_id = ? ORDER BY created_at, rowid`,
        userId,
    )
}

async function setup() {
    const harness = createHarness()
    seedStory(harness, 'truyen-vn', { slug: 'tu-tien', freeChapters: 1, chapters: 6 })
    const tokens = await harness.signIn('truyen-vn')
    return { harness, tokens, userId: tokens.user.userId }
}

describe('unlock with coins', () => {
    it('is idempotent: the same Idempotency-Key charges once and replays the result', async () => {
        const { harness, tokens, userId } = await setup()
        grant(harness, 'truyen-vn', userId, 'paid', 10)
        const request = { token: tokens.accessToken, idempotencyKey: 'unlock-key-0001', body: { slug: 'tu-tien', chapterNo: 2, method: 'coins' } }
        const first = await harness.call<UnlockResult>('POST', VN_UNLOCK, request)
        const second = await harness.call<UnlockResult>('POST', VN_UNLOCK, request)
        assert.equal(first.status, 200)
        assert.deepEqual(second.data, first.data)
        assert.deepEqual(first.data.wallet, { paid: 8, bonus: 0, total: 8 })
        assert.equal(ledgerRows(harness, userId).filter(row => row.kind === 'unlock').length, 1)
        const reused = await harness.call('POST', VN_UNLOCK, { ...request, body: { slug: 'tu-tien', chapterNo: 3, method: 'coins' } })
        assert.equal(reused.status, 409, 'a key cannot be reused for a different request')
        const chapter = await harness.call<ChapterPayload>('GET', '/v1/truyen-vn/me/stories/tu-tien/chapters/2', { token: tokens.accessToken })
        assert.equal(chapter.data.access, 'unlocked')
        assert.equal(chapter.data.paragraphs.length, 5)
    })

    it('requires an Idempotency-Key and never charges for free chapters', async () => {
        const { harness, tokens, userId } = await setup()
        grant(harness, 'truyen-vn', userId, 'paid', 10)
        const missing = await harness.call('POST', VN_UNLOCK, { token: tokens.accessToken, body: { slug: 'tu-tien', chapterNo: 2, method: 'coins' } })
        assert.equal(missing.status, 400)
        const free = await harness.call<UnlockResult>('POST', VN_UNLOCK, {
            token: tokens.accessToken,
            idempotencyKey: 'unlock-free-01',
            body: { slug: 'tu-tien', chapterNo: 1, method: 'coins' },
        })
        assert.equal(free.data.access, 'free')
        assert.equal(free.data.wallet.total, 10)
    })

    it('never goes negative when three unlocks race for a balance that covers one', async () => {
        const { harness, tokens, userId } = await setup()
        grant(harness, 'truyen-vn', userId, 'paid', 3)
        harness.d1.holdUntil(/GROUP BY bucket/, 3)
        const unlockChapter = (chapterNo: number) => harness.call<UnlockResult>('POST', VN_UNLOCK, {
            token: tokens.accessToken,
            idempotencyKey: `race-key-000${chapterNo}`,
            body: { slug: 'tu-tien', chapterNo, method: 'coins' },
        })
        const results = await Promise.all([unlockChapter(2), unlockChapter(3), unlockChapter(4)])
        const statuses = results.map(result => result.status).sort()
        assert.deepEqual(statuses, [200, 402, 402])
        assert.ok(results.filter(result => result.status === 402).every(result => result.error?.code === 'INSUFFICIENT_BALANCE'))
        const me = await harness.call<MePayload>('GET', '/v1/truyen-vn/me', { token: tokens.accessToken })
        assert.deepEqual(me.data.wallet, { paid: 1, bonus: 0, total: 1 })
        const unlocked = harness.d1.query(`SELECT chapter_no FROM unlocks WHERE app_id = 'truyen-vn' AND user_id = ?`, userId)
        assert.equal(unlocked.length, 1)
        const debitAttempts = harness.d1.executed.filter(statement => statement.sql.includes('UNION ALL'))
        assert.equal(debitAttempts.length, 3, 'all racers passed the pre-check; the conditional INSERT decided')
    })

    it('spends bonus before paid coins', async () => {
        const { harness, tokens, userId } = await setup()
        grant(harness, 'truyen-vn', userId, 'bonus', 1)
        grant(harness, 'truyen-vn', userId, 'paid', 5)
        const result = await harness.call<UnlockResult>('POST', VN_UNLOCK, {
            token: tokens.accessToken,
            idempotencyKey: 'bonus-first-1',
            body: { slug: 'tu-tien', chapterNo: 2, method: 'coins' },
        })
        assert.deepEqual(result.data.wallet, { paid: 4, bonus: 0, total: 4 })
        const debits = ledgerRows(harness, userId).filter(row => row.kind === 'unlock')
        assert.deepEqual(debits.map(row => [row.bucket, row.amount]), [['bonus', -1], ['paid', -1]])
    })

    it('refuses an unlock that the balance cannot cover and the database rejects overdrafts', async () => {
        const { harness, tokens, userId } = await setup()
        grant(harness, 'truyen-vn', userId, 'bonus', 1)
        const result = await harness.call('POST', VN_UNLOCK, {
            token: tokens.accessToken,
            idempotencyKey: 'too-poor-0001',
            body: { slug: 'tu-tien', chapterNo: 2, method: 'coins' },
        })
        assert.equal(result.status, 402)
        assert.throws(() => grant(harness, 'truyen-vn', userId, 'paid', -1), /INSUFFICIENT_BALANCE/)
        assert.throws(() => harness.d1.database.exec(`DELETE FROM wallet_ledger`), /LEDGER_APPEND_ONLY/)
    })
})

describe('free pass, check-in and membership', () => {
    it('allows one free pass per story every 23 hours', async () => {
        const { harness } = await setup()
        const pass = async (chapterNo: number, key: string) => harness.call<UnlockResult>('POST', VN_UNLOCK, {
            token: (await harness.signIn('truyen-vn')).accessToken,
            idempotencyKey: key,
            body: { slug: 'tu-tien', chapterNo, method: 'free_pass' },
        })
        assert.equal((await pass(2, 'pass-key-0001')).data.access, 'unlocked')
        const tooSoon = await pass(3, 'pass-key-0002')
        assert.equal(tooSoon.status, 403)
        harness.advance(22 * 3_600_000)
        assert.equal((await pass(3, 'pass-key-0003')).status, 403)
        harness.advance(3_600_000)
        assert.equal((await pass(3, 'pass-key-0004')).data.access, 'unlocked')
    })

    it('checks in once per market day and grants bonus coins', async () => {
        const { harness } = await setup()
        const checkin = async () => harness.call<CheckinResult>('POST', '/v1/truyen-vn/me/checkin', {
            token: (await harness.signIn('truyen-vn')).accessToken,
        })
        const first = await checkin()
        assert.equal(first.data.granted, MARKETS.vn.checkinReward)
        assert.equal(first.data.wallet.bonus, MARKETS.vn.checkinReward)
        assert.equal(first.data.nextAt, Date.UTC(2026, 10, 13, 17, 0, 0), 'next midnight in Asia/Ho_Chi_Minh')
        const again = await checkin()
        assert.equal(again.data.granted, 0)
        assert.equal(again.data.wallet.bonus, MARKETS.vn.checkinReward)
        harness.advance(14 * 3_600_000)
        const nextDay = await checkin()
        assert.equal(nextDay.data.granted, MARKETS.vn.checkinReward)
    })

    it('lets an active member read memberIncluded chapters only', async () => {
        const harness = createHarness()
        seedStory(harness, 'novel-us', { slug: 'plus-only', freeChapters: 1, memberIncluded: true, chapters: 3 })
        seedStory(harness, 'novel-us', { slug: 'coins-only', freeChapters: 1, memberIncluded: false, chapters: 3 })
        const tokens = await harness.signIn('novel-us')
        const read = async (slug: string) => harness.call<ChapterPayload>('GET', `/v1/novel-us/me/stories/${slug}/chapters/2`, {
            token: (await harness.signIn('novel-us')).accessToken,
        })
        assert.equal((await read('plus-only')).data.access, 'locked')
        activateMembership(harness, 'novel-us', tokens.user.userId, harness.now() + 86_400_000)
        const member = await read('plus-only')
        assert.equal(member.data.access, 'member')
        assert.equal(member.data.paragraphs.length, 5)
        const notIncluded = await read('coins-only')
        assert.equal(notIncluded.data.access, 'locked')
        assert.equal(notIncluded.data.paragraphs.length, 3)
        harness.advance(86_400_001)
        assert.equal((await read('plus-only')).data.access, 'locked', 'expired membership')
    })
})

describe('rewarded ads and reading time', () => {
    it('is forbidden while the market keeps rewarded ads disabled', async () => {
        const { harness, tokens } = await setup()
        const result = await harness.call('POST', '/v1/truyen-vn/me/ad-reward', {
            token: tokens.accessToken,
            idempotencyKey: 'ad-key-00001',
            body: { placement: 'chapter-end' },
        })
        assert.equal(result.status, 403)
        assert.match(result.error?.message ?? '', /not enabled/)
    })

    it('caps rewarded ads per day when enabled', async () => {
        const enabled: MarketConfig = { ...MARKETS.vn, adReward: { enabled: true, amount: 1, maxPerDay: 2 } }
        const harness = createHarness({ marketFor: appId => (appId === 'truyen-vn' ? enabled : marketForApp(appId)) })
        const tokens = await harness.signIn('truyen-vn')
        const watch = (key: string) => harness.call<{ granted: number, remainingToday: number }>('POST', '/v1/truyen-vn/me/ad-reward', {
            token: tokens.accessToken,
            idempotencyKey: key,
            body: { placement: 'chapter-end' },
        })
        assert.deepEqual([(await watch('ad-key-00001')).data.granted, (await watch('ad-key-00001')).data.granted], [1, 1])
        const second = await watch('ad-key-00002')
        assert.deepEqual([second.data.granted, second.data.remainingToday], [1, 0])
        assert.equal((await watch('ad-key-00003')).data.granted, 0)
    })

    it('credits reading time no faster than the wall clock', async () => {
        const { harness, tokens } = await setup()
        const report = (seconds: number) => harness.call<{ readingSeconds: number }>('POST', '/v1/truyen-vn/me/reading', {
            token: tokens.accessToken,
            body: { seconds },
        })
        assert.equal((await report(600)).data.readingSeconds, 600)
        harness.advance(30_000)
        assert.equal((await report(600)).data.readingSeconds, 630)
        assert.equal((await report(601)).status, 400)
    })
})
