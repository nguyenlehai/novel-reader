import type { AppId } from '@truyen/shared'
import { MARKETS, splitParagraphs } from '@truyen/shared'
import { z } from 'zod'
import { buildPreviewText, buildSearchText, chapterR2Key, chapterWordCount, normalizeBody } from '../src/content/chapter-text.ts'

export const REVIEWERS: Readonly<Record<AppId, string>> = {
    'truyen-vn': 'Ban biên tập Truyện Tiên',
    'novel-us': 'Moonquill Editorial',
}

const safeId = z.string().regex(/^[\w-]{1,120}$/)

const chapterSchema = z.object({
    chapterNo: z.number().int().min(1).max(100_000),
    title: z.string().min(1).max(200),
    body: z.string().min(1).max(400_000),
})

const storySchema = z.object({
    storyId: safeId,
    slug: z.string().regex(/^[a-z0-9-]{1,120}$/),
    title: z.string().min(1).max(200),
    author: z.string().min(1).max(120),
    synopsis: z.string().max(4000),
    coverHue: z.number().int().min(0).max(359),
    genres: z.array(z.string().max(60)).max(8),
    tags: z.array(z.string().max(60)).max(20),
    status: z.enum(['ongoing', 'completed']),
    audience: z.enum(['male', 'female', 'all']),
    freeChapters: z.number().int().min(0),
    memberIncluded: z.boolean(),
    aiLabel: z.string().max(120),
    heatLevel: z.number().int().min(0).max(5),
    contentWarnings: z.array(z.string().max(60)).max(20),
    rightsNote: z.string().max(1000),
    views: z.number().int().min(0),
    rating: z.number().min(0).max(5),
    ratingCount: z.number().int().min(0),
    updatedAt: z.union([z.number(), z.string()]),
    chapters: z.array(chapterSchema),
})

export const seedFileSchema = z.object({
    market: z.enum(['vn', 'us']),
    stories: z.array(storySchema),
})

export type SeedFile = z.infer<typeof seedFileSchema>
type SeedStory = SeedFile['stories'][number]

export type SeedOutput = {
    sql: string
    files: ReadonlyArray<{ key: string, body: string }>
}

/** SQL literal for generated seed files (values come from validated, trusted repo data). */
export function sqlLiteral(value: string | number | null): string {
    if (value === null) {
        return 'NULL'
    }
    if (typeof value === 'number') {
        if (!Number.isFinite(value)) {
            throw new TypeError('Non-finite number in seed')
        }
        return String(value)
    }
    return `'${value.replace(/'/g, `''`)}'`
}

function toMillis(value: number | string): number {
    const parsed = typeof value === 'number' ? value : Date.parse(value)
    if (!Number.isFinite(parsed)) {
        throw new TypeError(`Invalid updatedAt: ${String(value)}`)
    }
    return parsed
}

function row(values: ReadonlyArray<string | number | null>): string {
    return `(${values.map(sqlLiteral).join(', ')})`
}

function storySql(appId: AppId, story: SeedStory, totals: { chapters: number, words: number }): string {
    const updatedAt = toMillis(story.updatedAt)
    const values = row([
        appId,
        story.storyId,
        story.slug,
        story.title,
        story.author,
        story.synopsis,
        story.coverHue,
        JSON.stringify(story.genres),
        JSON.stringify(story.tags),
        story.status,
        story.audience,
        story.freeChapters,
        story.memberIncluded ? 1 : 0,
        story.aiLabel,
        story.heatLevel,
        JSON.stringify(story.contentWarnings),
        story.rightsNote,
        buildSearchText(story),
        totals.chapters,
        totals.words,
        story.views,
        Math.round(story.rating * story.ratingCount * 100) / 100,
        story.ratingCount,
        updatedAt,
        updatedAt,
    ])
    return `INSERT OR REPLACE INTO stories (app_id, story_id, slug, title, author, synopsis, cover_hue, genres_json,
  tags_json, status, audience, free_chapters, member_included, ai_label, heat_level, content_warnings_json, rights_note,
  search_text, chapter_count, word_count, views, rating_sum, rating_count, updated_at, created_at) VALUES ${values};`
}

function chapterRows(appId: AppId, story: SeedStory) {
    const market = MARKETS[appId === 'truyen-vn' ? 'vn' : 'us']
    const reviewedAt = toMillis(story.updatedAt)
    return story.chapters.map((chapter) => {
        const body = normalizeBody(chapter.body)
        if (splitParagraphs(body).length === 0) {
            throw new Error(`Empty chapter ${story.slug}#${chapter.chapterNo}`)
        }
        const key = chapterR2Key(appId, story.storyId, chapter.chapterNo)
        const words = chapterWordCount(body)
        const sql = `INSERT INTO chapters (app_id, story_id, chapter_no, title, word_count, status, reviewed_by,
  reviewed_at, publish_at, r2_key, preview_text, created_at, updated_at) VALUES ${row([
        appId,
        story.storyId,
        chapter.chapterNo,
        chapter.title,
        words,
        'published',
        REVIEWERS[appId],
        reviewedAt,
        null,
        key,
        buildPreviewText(body, market.previewParagraphs),
        reviewedAt,
        reviewedAt,
    ])};`
        return { key, body, words, sql }
    })
}

/** Builds idempotent SQL (re-running replaces the seeded stories) plus the R2 objects to upload. */
export function buildSeed(seeds: readonly SeedFile[]): SeedOutput {
    const parts = seeds.flatMap((seed) => {
        const appId = MARKETS[seed.market].appId
        return seed.stories.map((story) => {
            const chapters = chapterRows(appId, story)
            const totals = { chapters: chapters.length, words: chapters.reduce((sum, item) => sum + item.words, 0) }
            const sql = [
                `DELETE FROM chapters WHERE app_id = ${sqlLiteral(appId)} AND story_id = ${sqlLiteral(story.storyId)};`,
                storySql(appId, story, totals),
                ...chapters.map(item => item.sql),
            ].join('\n')
            return { sql, files: chapters.map(item => ({ key: item.key, body: item.body })) }
        })
    })
    const header = '-- Generated by apps/api/scripts/build-seed.ts. Do not edit by hand.'
    return { sql: [header, ...parts.map(part => part.sql)].join('\n\n'), files: parts.flatMap(part => part.files) }
}

export function uploadScript(keys: readonly string[], bucket: string): string {
    const lines = keys.map(key =>
        `npx wrangler r2 object put "$BUCKET/${key}" --file "r2/${key}" --content-type "text/plain; charset=utf-8" --remote`)
    return [
        '#!/usr/bin/env sh',
        '# Generated by scripts/build-seed.ts. Uploads chapter bodies to the REMOTE R2 bucket.',
        '# Review first and run only with the project owner\'s approval.',
        'set -eu',
        `BUCKET="\${R2_BUCKET:-${bucket}}"`,
        'cd "$(dirname "$0")"',
        ...lines,
        '',
    ].join('\n')
}
