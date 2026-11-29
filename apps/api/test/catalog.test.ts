import type { ChapterPayload, CommentItem, HomePayload, LibraryItem, Paginated, StoryDetail, StorySummary } from '@truyen/shared'
import assert from 'node:assert/strict'

import { describe, it } from 'node:test'
import { createHarness } from './helpers/harness.ts'
import { seedStory } from './helpers/seed.ts'

type DetailPayload = { story: StoryDetail, chapters: Array<{ chapterNo: number, isFree: boolean }> }

describe('public catalog', () => {
    it('returns free chapters in full and locked chapters as preview plus price', async () => {
        const harness = createHarness()
        seedStory(harness, 'truyen-vn', { slug: 'kiem-tien', freeChapters: 1, chapters: [
            { no: 1, paragraphs: 6 },
            { no: 2, paragraphs: 8, wordsPerParagraph: 400 },
        ] })
        const free = await harness.call<ChapterPayload>('GET', '/v1/truyen-vn/catalog/stories/kiem-tien/chapters/1')
        assert.equal(free.status, 200)
        assert.equal(free.data.access, 'free')
        assert.equal(free.data.paragraphs.length, 6)
        assert.equal(free.data.story.coverHue, 120)
        assert.equal(free.data.next, 2)

        const locked = await harness.call<ChapterPayload>('GET', '/v1/truyen-vn/catalog/stories/kiem-tien/chapters/2')
        assert.equal(locked.status, 200)
        assert.equal(locked.data.access, 'locked')
        assert.equal(locked.data.paragraphs.length, 3, 'only previewParagraphs are exposed')
        assert.equal(locked.data.price, 4, 'VN price = ceil(3200 words / 1000) LT')
        assert.equal(locked.data.prev, 1)
        assert.equal(locked.headers.get('cache-control'), 'public, s-maxage=60, stale-while-revalidate=300')
    })

    it('never serves drafts or chapters scheduled in the future', async () => {
        const harness = createHarness()
        seedStory(harness, 'truyen-vn', { slug: 'an-chuong', chapters: [
            { no: 1 },
            { no: 2, status: 'draft' },
            { no: 3, publishAt: harness.now() + 3_600_000 },
        ] })
        const draft = await harness.call('GET', '/v1/truyen-vn/catalog/stories/an-chuong/chapters/2')
        const scheduled = await harness.call('GET', '/v1/truyen-vn/catalog/stories/an-chuong/chapters/3')
        assert.equal(draft.status, 404)
        assert.equal(scheduled.status, 404)
        const detail = await harness.call<DetailPayload>('GET', '/v1/truyen-vn/catalog/stories/an-chuong')
        assert.deepEqual(detail.data.chapters.map(chapter => chapter.chapterNo), [1])
        harness.advance(3_600_001)
        const later = await harness.call('GET', '/v1/truyen-vn/catalog/stories/an-chuong/chapters/3')
        assert.equal(later.status, 200)
    })

    it('lists, filters, searches without diacritics and paginates', async () => {
        const harness = createHarness()
        seedStory(harness, 'truyen-vn', { slug: 'mot', title: 'Kiếm Đạo Độc Tôn', chapters: 1, genres: ['tien-hiep'], views: 50 })
        seedStory(harness, 'truyen-vn', { slug: 'hai', title: 'Ngôn Tình Phố Cổ', chapters: 1, genres: ['ngon-tinh'], views: 90, status: 'completed' })
        seedStory(harness, 'truyen-vn', { slug: 'rong', title: 'Chưa có chương', chapters: [{ no: 1, status: 'draft' }] })
        const all = await harness.call<Paginated<StorySummary>>('GET', '/v1/truyen-vn/catalog/stories?sort=views')
        assert.deepEqual(all.data.items.map(story => story.slug), ['hai', 'mot'])
        assert.equal(all.data.total, 2)
        const genre = await harness.call<Paginated<StorySummary>>('GET', '/v1/truyen-vn/catalog/stories?genre=ngon-tinh')
        assert.deepEqual(genre.data.items.map(story => story.slug), ['hai'])
        const search = await harness.call<Paginated<StorySummary>>('GET', '/v1/truyen-vn/catalog/stories?q=kiem%20dao')
        assert.deepEqual(search.data.items.map(story => story.slug), ['mot'])
        const wildcard = await harness.call<Paginated<StorySummary>>('GET', '/v1/truyen-vn/catalog/stories?q=%25')
        assert.equal(wildcard.data.total, 0, 'LIKE wildcards from the client are escaped')
        const paged = await harness.call<Paginated<StorySummary>>('GET', '/v1/truyen-vn/catalog/stories?pageSize=1&page=2&sort=views')
        assert.deepEqual(paged.data.items.map(story => story.slug), ['mot'])
        const invalid = await harness.call('GET', '/v1/truyen-vn/catalog/stories?sort=drop')
        assert.equal(invalid.status, 400)
        const home = await harness.call<HomePayload>('GET', '/v1/truyen-vn/catalog/home')
        assert.deepEqual(home.data.completed.map(story => story.slug), ['hai'])
        assert.equal(home.data.ranking.views[0]?.slug, 'hai')
    })

    it('isolates tenants: a story of one app is invisible to the other', async () => {
        const harness = createHarness()
        seedStory(harness, 'truyen-vn', { slug: 'chi-vn', chapters: 1 })
        const vn = await harness.call('GET', '/v1/truyen-vn/catalog/stories/chi-vn')
        const us = await harness.call('GET', '/v1/novel-us/catalog/stories/chi-vn')
        const usList = await harness.call<Paginated<StorySummary>>('GET', '/v1/novel-us/catalog/stories')
        assert.equal(vn.status, 200)
        assert.equal(us.status, 404)
        assert.equal(usList.data.total, 0)
    })

    it('answers health, unknown apps and unknown routes with stable envelopes', async () => {
        const harness = createHarness()
        const health = await harness.call<{ status: string, appId: string }>('GET', '/v1/novel-us/health')
        assert.equal(health.data.status, 'ok')
        assert.equal(health.data.appId, 'novel-us')
        assert.equal((await harness.call('GET', '/v1/other-app/health')).status, 404)
        assert.equal((await harness.call('GET', '/v1/novel-us/catalog/secrets')).status, 404)
        assert.equal((await harness.call('DELETE', '/v1/novel-us/catalog/home')).status, 405)
    })
})

describe('cORS and caching', () => {
    it('grants CORS only to configured origins and keeps private responses uncached', async () => {
        const harness = createHarness()
        const allowed = await harness.call('GET', '/v1/truyen-vn/health', { headers: { origin: 'https://truyentien.test' } })
        assert.equal(allowed.headers.get('access-control-allow-origin'), 'https://truyentien.test')
        const denied = await harness.call('GET', '/v1/truyen-vn/health', { headers: { origin: 'https://evil.test' } })
        assert.equal(denied.headers.get('access-control-allow-origin'), null)
        const preflight = await harness.worker.fetch(new Request('https://api.example.test/v1/truyen-vn/me/unlock', {
            method: 'OPTIONS',
            headers: { 'origin': 'https://moonquill.test', 'access-control-request-method': 'POST' },
        }), harness.env)
        assert.equal(preflight.status, 204)
        assert.match(preflight.headers.get('access-control-allow-headers') ?? '', /idempotency-key/)
        const tokens = await harness.signIn('truyen-vn')
        const me = await harness.call('GET', '/v1/truyen-vn/me', { token: tokens.accessToken })
        assert.equal(me.headers.get('cache-control'), 'no-store')
        const error = await harness.call('GET', '/v1/truyen-vn/catalog/stories/khong-co')
        assert.equal(error.headers.get('cache-control'), 'no-store')
    })
})

describe('library and comments', () => {
    it('upserts the library keeping omitted fields and lists it', async () => {
        const harness = createHarness()
        seedStory(harness, 'novel-us', { slug: 'moon', chapters: 3 })
        const tokens = await harness.signIn('novel-us')
        const first = await harness.call<{ item: LibraryItem }>('PUT', '/v1/novel-us/me/library/moon', {
            token: tokens.accessToken,
            body: { lastChapterNo: 1, progress: 0.4, followed: true },
        })
        assert.equal(first.status, 200)
        const second = await harness.call<{ item: LibraryItem }>('PUT', '/v1/novel-us/me/library/moon', {
            token: tokens.accessToken,
            body: { lastChapterNo: 2 },
        })
        assert.equal(second.data.item.lastChapterNo, 2)
        assert.equal(second.data.item.progress, 0.4)
        assert.equal(second.data.item.followed, true)
        const list = await harness.call<{ items: LibraryItem[] }>('GET', '/v1/novel-us/me/library', { token: tokens.accessToken })
        assert.equal(list.data.items.length, 1)
        assert.equal(list.data.items[0]?.story.slug, 'moon')
        const other = await harness.signIn('novel-us', { sub: 'other', email: 'other@example.test' })
        const otherList = await harness.call<{ items: LibraryItem[] }>('GET', '/v1/novel-us/me/library', { token: other.accessToken })
        assert.equal(otherList.data.items.length, 0)
    })

    it('posts and lists comments per chapter', async () => {
        const harness = createHarness()
        seedStory(harness, 'truyen-vn', { slug: 'binh-luan', chapters: 2 })
        const tokens = await harness.signIn('truyen-vn', { name: 'Đạo Hữu' })
        const posted = await harness.call('POST', '/v1/truyen-vn/me/comments', {
            token: tokens.accessToken,
            body: { slug: 'binh-luan', chapterNo: 2, body: '  Hay quá!\u0007  ' },
        })
        assert.equal(posted.status, 200)
        const tooLong = await harness.call('POST', '/v1/truyen-vn/me/comments', {
            token: tokens.accessToken,
            body: { slug: 'binh-luan', chapterNo: 2, body: 'x'.repeat(1001) },
        })
        assert.equal(tooLong.status, 400)
        const list = await harness.call<{ items: CommentItem[] }>('GET', '/v1/truyen-vn/catalog/stories/binh-luan/comments?chapter=2')
        assert.equal(list.data.items.length, 1)
        assert.equal(list.data.items[0]?.body, 'Hay quá!')
        assert.equal(list.data.items[0]?.displayName, 'Đạo Hữu')
        const other = await harness.call<{ items: CommentItem[] }>('GET', '/v1/truyen-vn/catalog/stories/binh-luan/comments?chapter=1')
        assert.equal(other.data.items.length, 0)
    })
})
