import type { AdminStoryInput, ChapterPayload, StoryDetail } from '@truyen/shared'
import type { AdminChapterMeta } from '../src/repo/chapters.ts'
import assert from 'node:assert/strict'

import { describe, it } from 'node:test'
import { createHarness } from './helpers/harness.ts'
import { chapterBody } from './helpers/seed.ts'

const STORY: AdminStoryInput = {
    slug: 'truyen-moi',
    title: 'Truyện Mới',
    author: 'Ban biên tập',
    synopsis: 'Giới thiệu',
    coverHue: 200,
    genres: ['tien-hiep'],
    tags: ['he-thong'],
    status: 'ongoing',
    audience: 'all',
    freeChapters: 1,
    memberIncluded: true,
    aiLabel: 'Dịch bằng AI · biên tập bởi người',
    heatLevel: 0,
    contentWarnings: [],
    rightsNote: 'Public domain',
}

async function adminSetup() {
    const harness = createHarness()
    const admin = await harness.signIn('truyen-vn', { email: 'editor@truyentien.test', sub: 'editor' })
    const reader = await harness.signIn('truyen-vn', { email: 'reader@example.test', sub: 'reader' })
    return { harness, admin: admin.accessToken, reader: reader.accessToken }
}

describe('admin', () => {
    it('is forbidden for readers', async () => {
        const { harness, reader } = await adminSetup()
        const result = await harness.call('POST', '/v1/truyen-vn/admin/stories', { token: reader, body: STORY })
        assert.equal(result.status, 403)
        assert.equal(result.error?.code, 'FORBIDDEN')
    })

    it('creates a story, saves drafts and requires a reviewer to publish', async () => {
        const { harness, admin } = await adminSetup()
        const created = await harness.call<{ story: StoryDetail }>('POST', '/v1/truyen-vn/admin/stories', { token: admin, body: STORY })
        assert.equal(created.status, 200)
        assert.equal((await harness.call('POST', '/v1/truyen-vn/admin/stories', { token: admin, body: STORY })).status, 409)

        const body = chapterBody(1, 6, 50)
        const path = '/v1/truyen-vn/admin/stories/truyen-moi/chapters/1'
        const unreviewed = await harness.call('PUT', path, {
            token: admin,
            body: { title: 'Chương 1', body, status: 'published', reviewedBy: '  ' },
        })
        assert.equal(unreviewed.status, 400)
        assert.match(unreviewed.error?.message ?? '', /reviewedBy/)

        const draft = await harness.call<{ chapter: AdminChapterMeta }>('PUT', path, {
            token: admin,
            body: { title: 'Chương 1', body, status: 'draft', reviewedBy: '' },
        })
        assert.equal(draft.data.chapter.status, 'draft')
        assert.equal((await harness.call('GET', '/v1/truyen-vn/catalog/stories/truyen-moi')).status, 404)

        const published = await harness.call<{ chapter: AdminChapterMeta }>('PUT', path, {
            token: admin,
            body: { title: 'Chương 1', body, status: 'published', reviewedBy: 'Ban biên tập Truyện Tiên' },
        })
        assert.equal(published.data.chapter.reviewedBy, 'Ban biên tập Truyện Tiên')
        assert.equal(published.data.chapter.wordCount, 300)
        assert.equal(harness.r2.objects.get(`truyen-vn/${created.data.story.storyId}/1.txt`), body)

        const publicChapter = await harness.call<ChapterPayload>('GET', '/v1/truyen-vn/catalog/stories/truyen-moi/chapters/1')
        assert.equal(publicChapter.data.paragraphs.length, 6)
        const detail = await harness.call<{ story: StoryDetail }>('GET', '/v1/truyen-vn/catalog/stories/truyen-moi')
        assert.equal(detail.data.story.chapterCount, 1)
        assert.equal(detail.data.story.wordCount, 300)
    })

    it('lists drafts and reads full chapter bodies for admins', async () => {
        const { harness, admin } = await adminSetup()
        await harness.call('POST', '/v1/truyen-vn/admin/stories', { token: admin, body: STORY })
        await harness.call('PUT', '/v1/truyen-vn/admin/stories/truyen-moi/chapters/2', {
            token: admin,
            body: { title: 'Chương 2', body: chapterBody(2), status: 'draft', reviewedBy: '' },
        })
        const list = await harness.call<{ items: StoryDetail[] }>('GET', '/v1/truyen-vn/admin/stories', { token: admin })
        assert.deepEqual(list.data.items.map(story => story.slug), ['truyen-moi'])
        const story = await harness.call<{ chapters: AdminChapterMeta[] }>('GET', '/v1/truyen-vn/admin/stories/truyen-moi', { token: admin })
        assert.deepEqual(story.data.chapters.map(chapter => [chapter.chapterNo, chapter.status]), [[2, 'draft']])
        const chapter = await harness.call<{ chapter: AdminChapterMeta, body: string }>(
            'GET',
            '/v1/truyen-vn/admin/stories/truyen-moi/chapters/2',
            { token: admin },
        )
        assert.equal(chapter.data.body, chapterBody(2))
        const renamed = await harness.call<{ story: StoryDetail }>('PUT', '/v1/truyen-vn/admin/stories/truyen-moi', {
            token: admin,
            body: { ...STORY, slug: 'ten-moi', title: 'Tên Mới' },
        })
        assert.equal(renamed.data.story.slug, 'ten-moi')
    })

    it('rejects oversized chapter bodies', async () => {
        const { harness, admin } = await adminSetup()
        await harness.call('POST', '/v1/truyen-vn/admin/stories', { token: admin, body: STORY })
        const huge = await harness.call('PUT', '/v1/truyen-vn/admin/stories/truyen-moi/chapters/1', {
            token: admin,
            body: { title: 'x', body: 'chữ '.repeat(200_000), status: 'draft', reviewedBy: '' },
        })
        assert.equal(huge.status, 413)
    })
})
