import type { AppId } from '@truyen/shared'
import type { Harness } from './harness.ts'
import { countWords } from '@truyen/shared'
import { buildPreviewText, buildSearchText, chapterR2Key } from '../../src/content/chapter-text.ts'

export type ChapterSeed = {
    no: number
    paragraphs?: number
    wordsPerParagraph?: number
    status?: 'draft' | 'published'
    publishAt?: number | null
}

export type StorySeed = {
    slug: string
    storyId?: string
    title?: string
    freeChapters?: number
    memberIncluded?: boolean
    chapters: number | ChapterSeed[]
    status?: 'ongoing' | 'completed'
    genres?: string[]
    views?: number
}

export function chapterBody(no: number, paragraphs = 5, wordsPerParagraph = 100): string {
    return Array.from({ length: paragraphs }, (_, index) => {
        const filler = Array.from({ length: Math.max(0, wordsPerParagraph - 4) }, () => 'chu').join(' ')
        return `Chuong ${no} doan ${index + 1} ${filler}`.trim()
    }).join('\n\n')
}

function normalizeChapters(chapters: StorySeed['chapters']): ChapterSeed[] {
    return typeof chapters === 'number'
        ? Array.from({ length: chapters }, (_, index) => ({ no: index + 1 }))
        : chapters
}

/** Inserts a story with chapters straight into D1/R2 (bypassing the admin API). */
export function seedStory(harness: Harness, appId: AppId, seed: StorySeed): { storyId: string } {
    const storyId = seed.storyId ?? `story-${seed.slug}`
    const now = harness.now()
    const chapters = normalizeChapters(seed.chapters).map((chapter) => {
        const body = chapterBody(chapter.no, chapter.paragraphs, chapter.wordsPerParagraph)
        return { ...chapter, body, words: countWords(body), status: chapter.status ?? 'published' }
    })
    const published = chapters.filter(chapter => chapter.status === 'published')
    const title = seed.title ?? `Truyen ${seed.slug}`
    const genres = seed.genres ?? ['tien-hiep']
    const searchText = buildSearchText({ title, author: 'Tac Gia', genres, tags: [] })
    harness.d1.database.prepare(
        `INSERT INTO stories (app_id, story_id, slug, title, author, synopsis, cover_hue, genres_json, tags_json, status,
           audience, free_chapters, member_included, ai_label, heat_level, content_warnings_json, rights_note,
           search_text, chapter_count, word_count, views, rating_sum, rating_count, updated_at, created_at)
         VALUES (?, ?, ?, ?, 'Tac Gia', 'Gioi thieu', 120, ?, '[]', ?, 'all', ?, ?, 'AI', 0, '[]', '', ?, ?, ?, ?, 9, 2, ?, ?)`,
    ).run(
        appId,
        storyId,
        seed.slug,
        title,
        JSON.stringify(genres),
        seed.status ?? 'ongoing',
        seed.freeChapters ?? 2,
        seed.memberIncluded ? 1 : 0,
        searchText,
        published.length,
        published.reduce((sum, chapter) => sum + chapter.words, 0),
        seed.views ?? 0,
        now,
        now,
    )
    chapters.forEach((chapter) => {
        const key = chapterR2Key(appId, storyId, chapter.no)
        harness.r2.objects.set(key, chapter.body)
        harness.d1.database.prepare(
            `INSERT INTO chapters (app_id, story_id, chapter_no, title, word_count, status, reviewed_by, reviewed_at,
               publish_at, r2_key, preview_text, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ).run(
            appId,
            storyId,
            chapter.no,
            `Chuong ${chapter.no}`,
            chapter.words,
            chapter.status,
            chapter.status === 'published' ? 'Editor' : null,
            chapter.status === 'published' ? now : null,
            chapter.publishAt ?? null,
            key,
            buildPreviewText(chapter.body, 3),
            now,
            now,
        )
    })
    return { storyId }
}

export function grant(harness: Harness, appId: AppId, userId: string, bucket: 'paid' | 'bonus', amount: number): void {
    harness.d1.database.prepare(
        `INSERT INTO wallet_ledger (app_id, entry_id, user_id, bucket, amount, kind, ref, idempotency_key, created_at)
         VALUES (?, ?, ?, ?, ?, 'adjust', 'test', ?, ?)`,
    ).run(appId, crypto.randomUUID(), userId, bucket, amount, `grant:${crypto.randomUUID()}`, harness.now())
}

export function activateMembership(harness: Harness, appId: AppId, userId: string, until: number): void {
    harness.d1.database.prepare(
        `INSERT INTO memberships (app_id, user_id, plan, status, current_period_end, provider, provider_ref,
           created_at, updated_at) VALUES (?, ?, 'test-plan', 'active', ?, 'sandbox', NULL, ?, ?)`,
    ).run(appId, userId, until, harness.now(), harness.now())
}
