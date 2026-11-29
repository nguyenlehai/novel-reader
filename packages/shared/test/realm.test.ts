import assert from 'node:assert/strict'

import { describe, it } from 'node:test'
import { realmFor, realmSteps } from '../src/realm.ts'

describe('realms', () => {
    it('starts every reader at level 0', () => {
        assert.equal(realmFor('vn', 0).name, 'Phàm Nhân')
        assert.equal(realmFor('us', 0).name, 'New Reader')
        assert.equal(realmFor('vn', -10).level, 0)
    })

    it('advances with reading minutes and reports progress to the next realm', () => {
        const halfway = realmFor('vn', 30 * 60)
        assert.deepEqual([halfway.level, halfway.nextName, halfway.progress], [0, 'Luyện Khí', 0.5])
        assert.equal(realmFor('vn', 60 * 60).name, 'Luyện Khí')
    })

    it('caps at the last realm with full progress', () => {
        const steps = realmSteps('us')
        const top = realmFor('us', 10_000_000)
        assert.equal(top.level, steps.length - 1)
        assert.equal(top.nextName, null)
        assert.equal(top.progress, 1)
    })
})
