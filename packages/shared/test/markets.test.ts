import assert from 'node:assert/strict'

import { describe, it } from 'node:test'
import { APP_IDS, coinsToFiat, findMembershipPlan, findTopupPack, isAppId, marketForApp, MARKETS } from '../src/markets.ts'

describe('market config', () => {
    it('maps app ids to markets', () => {
        assert.equal(marketForApp('truyen-vn').id, 'vn')
        assert.equal(marketForApp('novel-us').id, 'us')
        assert.deepEqual(APP_IDS.map(isAppId), [true, true])
        assert.equal(isAppId('other'), false)
    })

    it('keeps product ids unique across markets', () => {
        const ids = Object.values(MARKETS).flatMap(market => [
            ...market.topupPacks.map(pack => pack.packId),
            ...market.membershipPlans.map(plan => plan.planId),
        ])
        assert.equal(new Set(ids).size, ids.length)
    })

    it('finds packs and plans only in their own market', () => {
        assert.equal(findTopupPack(MARKETS.vn, 'vn-50k')?.coins, 525)
        assert.equal(findTopupPack(MARKETS.vn, 'us-099'), undefined)
        assert.equal(findMembershipPlan(MARKETS.us, 'us-plus-month')?.periodDays, 30)
    })

    it('converts coins to an approximate fiat value from the base pack', () => {
        assert.equal(coinsToFiat(MARKETS.vn, 100), 10_000)
        assert.ok(Math.abs(coinsToFiat(MARKETS.us, 100) - 0.99) < 1e-9)
    })
})
