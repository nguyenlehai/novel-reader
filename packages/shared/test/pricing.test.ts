import assert from 'node:assert/strict'

import { describe, it } from 'node:test'
import { MARKETS } from '../src/markets.ts'
import {
    baseChapterPrice,
    bundlePrice,
    canUseFreePass,
    chapterAccess,
    chapterPrice,
    isFreeChapter,
    makeWallet,
    planSpend,
} from '../src/pricing.ts'

const HOUR = 3_600_000

describe('chapter prices', () => {
    it('charges VN 1 LT per 1,000 words with a minimum of 2', () => {
        assert.equal(baseChapterPrice(MARKETS.vn, 0), 2)
        assert.equal(baseChapterPrice(MARKETS.vn, 1_999), 2)
        assert.equal(baseChapterPrice(MARKETS.vn, 2_001), 3)
        assert.equal(baseChapterPrice(MARKETS.vn, 3_200), 4)
    })

    it('charges US 12 coins plus 2 per 1,000 words, capped at 25', () => {
        assert.equal(baseChapterPrice(MARKETS.us, 500), 12)
        assert.equal(baseChapterPrice(MARKETS.us, 2_500), 16)
        assert.equal(baseChapterPrice(MARKETS.us, 50_000), 25)
    })

    it('applies the member discount (VN 20%, US free)', () => {
        assert.equal(chapterPrice(MARKETS.vn, 5_000, true), 4)
        assert.equal(chapterPrice(MARKETS.vn, 5_000, false), 5)
        assert.equal(chapterPrice(MARKETS.us, 5_000, true), 0)
    })

    it('prices a bundle at about 65% of the chapter sum', () => {
        assert.equal(bundlePrice([10, 10, 10]), 20)
        assert.equal(bundlePrice([]), 0)
    })
})

describe('access rules', () => {
    const rules = { freeChapters: 3, memberIncluded: true }

    it('orders free, unlocked, member, locked', () => {
        assert.equal(chapterAccess(rules, 3, { isMember: false, isUnlocked: false }), 'free')
        assert.equal(chapterAccess(rules, 4, { isMember: true, isUnlocked: true }), 'unlocked')
        assert.equal(chapterAccess(rules, 4, { isMember: true, isUnlocked: false }), 'member')
        assert.equal(chapterAccess({ ...rules, memberIncluded: false }, 4, { isMember: true, isUnlocked: false }), 'locked')
        assert.equal(isFreeChapter(rules, 0), false)
    })

    it('allows a free pass once every N hours', () => {
        assert.equal(canUseFreePass(null, 0, 23), true)
        assert.equal(canUseFreePass(0, 23 * HOUR - 1, 23), false)
        assert.equal(canUseFreePass(0, 23 * HOUR, 23), true)
    })
})

describe('wallet spending', () => {
    it('spends bonus first and refuses what the wallet cannot cover', () => {
        assert.deepEqual(planSpend(makeWallet(10, 3), 5), { fromBonus: 3, fromPaid: 2 })
        assert.deepEqual(planSpend(makeWallet(10, 8), 5), { fromBonus: 5, fromPaid: 0 })
        assert.equal(planSpend(makeWallet(1, 1), 3), null)
        assert.equal(planSpend(makeWallet(1, 1), -1), null)
    })

    it('normalises wallet values', () => {
        assert.deepEqual(makeWallet(-5, 2.9), { paid: 0, bonus: 2, total: 2 })
    })
})
