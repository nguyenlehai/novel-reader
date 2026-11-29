import type { ChapterPayload, Paginated, StorySummary } from '@truyen/shared'
import type { SeedFile } from '../scripts/seed-lib.ts'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { describe, it } from 'node:test'
import { buildSeed, seedFileSchema, sqlLiteral, uploadScript } from '../scripts/seed-lib.ts'
import { createHarness } from './helpers/harness.ts'

const FIXTURE: SeedFile = {
    market: 'us',
    stories: [{
        storyId: 'moon-001',
        slug: 'alpha-s-bride',
        title: 'The Alpha\'s Bride',
        author: 'Moonquill Originals',
        synopsis: 'A bride. A pack.',
        coverHue: 280,
        genres: ['werewolf'],
        tags: ['fated-mates'],
        status: 'ongoing',
        audience: 'female',
        freeChapters: 1,
        memberIncluded: true,
        aiLabel: 'AI Original · human-edited',
        heatLevel: 2,
        contentWarnings: ['violence'],
        rightsNote: 'Original',
        views: 1200,
        rating: 4.6,
        ratingCount: 10,
        updatedAt: '2026-11-01T00:00:00Z',
        chapters: [
            { chapterNo: 1, title: 'Moonrise', body: 'One.\n\nTwo.\n\nThree.\n\nFour.' },
            { chapterNo: 2, title: 'Howl', body: 'Alpha one.\n\nAlpha two.\n\nAlpha three.\n\nAlpha four.\n\nAlpha five.' },
        ],
    }],
}

function loadSql(harness: ReturnType<typeof createHarness>, seed: ReturnType<typeof buildSeed>): void {
    harness.d1.database.exec(seed.sql)
    seed.files.forEach(file => harness.r2.objects.set(file.key, file.body))
}

describe('seed builder', () => {
    it('escapes SQL literals', () => {
        assert.equal(sqlLiteral('Alpha\'s'), '\'Alpha\'\'s\'')
        assert.equal(sqlLiteral(null), 'NULL')
        assert.throws(() => sqlLiteral(Number.NaN))
    })

    it('produces SQL that the migration accepts and the catalog serves (idempotently)', async () => {
        const harness = createHarness()
        const seed = buildSeed([FIXTURE])
        loadSql(harness, seed)
        loadSql(harness, seed)
        assert.deepEqual(seed.files.map(file => file.key), ['novel-us/moon-001/1.txt', 'novel-us/moon-001/2.txt'])
        const list = await harness.call<Paginated<StorySummary>>('GET', '/v1/novel-us/catalog/stories')
        assert.equal(list.data.total, 1)
        assert.equal(list.data.items[0]?.chapterCount, 2)
        assert.equal(list.data.items[0]?.rating, 4.6)
        const locked = await harness.call<ChapterPayload>('GET', '/v1/novel-us/catalog/stories/alpha-s-bride/chapters/2')
        assert.deepEqual(locked.data.paragraphs, ['Alpha one.', 'Alpha two.', 'Alpha three.'])
        const reviewers = harness.d1.query(`SELECT DISTINCT reviewed_by FROM chapters`)
        assert.deepEqual(reviewers, [{ reviewed_by: 'Moonquill Editorial' }])
        assert.match(uploadScript(seed.files.map(file => file.key), 'truyen-chapters'), /--remote/)
    })

    it('rejects unsafe story ids that could escape the R2 directory', () => {
        const bad = { ...FIXTURE, stories: [{ ...FIXTURE.stories[0], storyId: '../etc' }] }
        assert.equal(seedFileSchema.safeParse(bad).success, false)
    })

    it('accepts the web seed files when they exist', () => {
        const dataDir = join(import.meta.dirname, '..', '..', 'web', 'app', 'data')
        const files = ['seed-vn.json', 'seed-us.json'].map(name => join(dataDir, name)).filter(path => existsSync(path))
        const seeds = files.map(path => seedFileSchema.parse(JSON.parse(readFileSync(path, 'utf8'))))
        const harness = createHarness()
        loadSql(harness, buildSeed(seeds))
        const count = harness.d1.query('SELECT COUNT(*) AS total FROM stories')[0]?.total
        assert.equal(count, seeds.reduce((sum, seed) => sum + seed.stories.length, 0))
    })
})
