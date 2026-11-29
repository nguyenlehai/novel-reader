import type { AdminStoryInput, AppId, StoryDetail, StorySummary } from '@truyen/shared'
import { buildSearchText } from '../content/chapter-text.ts'
import { flag, parseStringArray } from './rows.ts'

export type StoryRow = {
    story_id: string
    slug: string
    title: string
    author: string
    synopsis: string
    cover_hue: number
    genres_json: string
    tags_json: string
    status: 'ongoing' | 'completed'
    audience: 'male' | 'female' | 'all'
    free_chapters: number
    member_included: number
    ai_label: string
    heat_level: number
    content_warnings_json: string
    rights_note: string
    chapter_count: number
    word_count: number
    views: number
    rating_sum: number
    rating_count: number
    updated_at: number
    created_at: number
}

export const STORY_COLUMNS = `story_id, slug, title, author, synopsis, cover_hue, genres_json, tags_json, status,
  audience, free_chapters, member_included, ai_label, heat_level, content_warnings_json, rights_note,
  chapter_count, word_count, views, rating_sum, rating_count, updated_at, created_at`

export function averageRating(row: Pick<StoryRow, 'rating_sum' | 'rating_count'>): number {
    return row.rating_count > 0 ? Math.round((row.rating_sum / row.rating_count) * 10) / 10 : 0
}

export function toSummary(row: StoryRow): StorySummary {
    return {
        storyId: row.story_id,
        slug: row.slug,
        title: row.title,
        author: row.author,
        synopsis: row.synopsis,
        coverHue: row.cover_hue,
        genres: parseStringArray(row.genres_json),
        tags: parseStringArray(row.tags_json),
        status: row.status,
        audience: row.audience,
        chapterCount: row.chapter_count,
        wordCount: row.word_count,
        views: row.views,
        rating: averageRating(row),
        ratingCount: row.rating_count,
        aiLabel: row.ai_label,
        heatLevel: row.heat_level,
        updatedAt: row.updated_at,
    }
}

export function toDetail(row: StoryRow): StoryDetail {
    return {
        ...toSummary(row),
        freeChapters: row.free_chapters,
        memberIncluded: row.member_included === 1,
        contentWarnings: parseStringArray(row.content_warnings_json),
        rightsNote: row.rights_note,
    }
}

export async function findStoryBySlug(db: D1Database, appId: AppId, slug: string): Promise<StoryRow | null> {
    return db.prepare(`SELECT ${STORY_COLUMNS} FROM stories WHERE app_id = ? AND slug = ?`)
        .bind(appId, slug)
        .first<StoryRow>()
}

export async function listAllStories(db: D1Database, appId: AppId): Promise<StoryRow[]> {
    const result = await db.prepare(
        `SELECT ${STORY_COLUMNS} FROM stories WHERE app_id = ? ORDER BY updated_at DESC LIMIT 500`,
    ).bind(appId).all<StoryRow>()
    return result.results
}

function storyValues(input: AdminStoryInput): unknown[] {
    return [
        input.slug,
        input.title,
        input.author,
        input.synopsis,
        input.coverHue,
        JSON.stringify(input.genres),
        JSON.stringify(input.tags),
        input.status,
        input.audience,
        input.freeChapters,
        flag(input.memberIncluded),
        input.aiLabel,
        input.heatLevel,
        JSON.stringify(input.contentWarnings),
        input.rightsNote,
        buildSearchText(input),
    ]
}

export async function insertStory(
    db: D1Database,
    appId: AppId,
    storyId: string,
    input: AdminStoryInput,
    now: number,
): Promise<void> {
    await db.prepare(
        `INSERT INTO stories (app_id, story_id, slug, title, author, synopsis, cover_hue, genres_json, tags_json,
           status, audience, free_chapters, member_included, ai_label, heat_level, content_warnings_json,
           rights_note, search_text, chapter_count, word_count, views, rating_sum, rating_count, updated_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, 0, 0, ?, ?)`,
    ).bind(appId, storyId, ...storyValues(input), now, now).run()
}

export async function updateStory(
    db: D1Database,
    appId: AppId,
    storyId: string,
    input: AdminStoryInput,
    now: number,
): Promise<void> {
    await db.prepare(
        `UPDATE stories SET slug = ?, title = ?, author = ?, synopsis = ?, cover_hue = ?, genres_json = ?,
           tags_json = ?, status = ?, audience = ?, free_chapters = ?, member_included = ?, ai_label = ?,
           heat_level = ?, content_warnings_json = ?, rights_note = ?, search_text = ?, updated_at = ?
         WHERE app_id = ? AND story_id = ?`,
    ).bind(...storyValues(input), now, appId, storyId).run()
}

/** Recomputes chapter_count/word_count from published chapters. */
export function refreshStoryStatsStatement(
    db: D1Database,
    appId: AppId,
    storyId: string,
    now: number,
): D1PreparedStatement {
    return db.prepare(
        `UPDATE stories SET
           chapter_count = (SELECT COUNT(*) FROM chapters
                             WHERE app_id = ? AND story_id = ? AND status = 'published'),
           word_count = (SELECT COALESCE(SUM(word_count), 0) FROM chapters
                          WHERE app_id = ? AND story_id = ? AND status = 'published'),
           updated_at = ?
         WHERE app_id = ? AND story_id = ?`,
    ).bind(appId, storyId, appId, storyId, now, appId, storyId)
}
