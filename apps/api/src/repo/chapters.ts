import type { AppId, ChapterMeta, ChapterStatus } from '@truyen/shared'
import { isFreeChapter } from '@truyen/shared'

export type ChapterRow = {
    chapter_no: number
    title: string
    word_count: number
    status: ChapterStatus
    reviewed_by: string | null
    reviewed_at: number | null
    publish_at: number | null
    r2_key: string
    preview_text: string
    updated_at: number
}

export type ChapterMetaRow = Omit<ChapterRow, 'preview_text' | 'r2_key'>

export type AdminChapterMeta = ChapterMeta & {
    status: ChapterStatus
    reviewedBy: string
    reviewedAt: number | null
    publishAt: number | null
}

export type ChapterWrite = {
    title: string
    wordCount: number
    status: ChapterStatus
    reviewedBy: string | null
    reviewedAt: number | null
    publishAt: number | null
    r2Key: string
    previewText: string
}

const META_COLUMNS = 'chapter_no, title, word_count, status, reviewed_by, reviewed_at, publish_at, updated_at'
const VISIBLE = `status = 'published' AND (publish_at IS NULL OR publish_at <= ?)`

export function isChapterPublic(row: Pick<ChapterRow, 'status' | 'publish_at'>, now: number): boolean {
    return row.status === 'published' && (row.publish_at === null || row.publish_at <= now)
}

export function toChapterMeta(row: ChapterMetaRow, freeChapters: number): ChapterMeta {
    return {
        chapterNo: row.chapter_no,
        title: row.title,
        wordCount: row.word_count,
        publishedAt: row.publish_at ?? row.reviewed_at ?? row.updated_at,
        isFree: isFreeChapter({ freeChapters, memberIncluded: false }, row.chapter_no),
    }
}

export function toAdminChapterMeta(row: ChapterMetaRow, freeChapters: number): AdminChapterMeta {
    return {
        ...toChapterMeta(row, freeChapters),
        status: row.status,
        reviewedBy: row.reviewed_by ?? '',
        reviewedAt: row.reviewed_at,
        publishAt: row.publish_at,
    }
}

export async function listChapters(
    db: D1Database,
    appId: AppId,
    storyId: string,
    options: { includeDrafts: boolean, now: number },
): Promise<ChapterMetaRow[]> {
    const statement = options.includeDrafts
        ? db.prepare(
                `SELECT ${META_COLUMNS} FROM chapters WHERE app_id = ? AND story_id = ? ORDER BY chapter_no LIMIT 5000`,
            ).bind(appId, storyId)
        : db.prepare(
                `SELECT ${META_COLUMNS} FROM chapters WHERE app_id = ? AND story_id = ? AND ${VISIBLE}
              ORDER BY chapter_no LIMIT 5000`,
            ).bind(appId, storyId, options.now)
    const result = await statement.all<ChapterMetaRow>()
    return result.results
}

export async function findChapter(
    db: D1Database,
    appId: AppId,
    storyId: string,
    chapterNo: number,
): Promise<ChapterRow | null> {
    return db.prepare(
        `SELECT ${META_COLUMNS}, r2_key, preview_text FROM chapters
          WHERE app_id = ? AND story_id = ? AND chapter_no = ?`,
    ).bind(appId, storyId, chapterNo).first<ChapterRow>()
}

/** Previous/next chapter numbers among published chapters (or all chapters for admins). */
export async function neighbours(
    db: D1Database,
    appId: AppId,
    storyId: string,
    chapterNo: number,
    options: { includeDrafts: boolean, now: number },
): Promise<{ prev: number | null, next: number | null }> {
    const visibility = options.includeDrafts ? '' : `AND ${VISIBLE}`
    const visibilityParams = options.includeDrafts ? [] : [options.now]
    const row = await db.prepare(
        `SELECT
           (SELECT MAX(chapter_no) FROM chapters
             WHERE app_id = ? AND story_id = ? AND chapter_no < ? ${visibility}) AS prev,
           (SELECT MIN(chapter_no) FROM chapters
             WHERE app_id = ? AND story_id = ? AND chapter_no > ? ${visibility}) AS next`,
    ).bind(appId, storyId, chapterNo, ...visibilityParams, appId, storyId, chapterNo, ...visibilityParams).first<{ prev: number | null, next: number | null }>()
    return { prev: row?.prev ?? null, next: row?.next ?? null }
}

export function upsertChapterStatement(
    db: D1Database,
    appId: AppId,
    storyId: string,
    chapterNo: number,
    write: ChapterWrite,
    now: number,
): D1PreparedStatement {
    return db.prepare(
        `INSERT INTO chapters (app_id, story_id, chapter_no, title, word_count, status, reviewed_by, reviewed_at,
                               publish_at, r2_key, preview_text, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (app_id, story_id, chapter_no) DO UPDATE SET
           title = excluded.title, word_count = excluded.word_count, status = excluded.status,
           reviewed_by = excluded.reviewed_by, reviewed_at = excluded.reviewed_at, publish_at = excluded.publish_at,
           r2_key = excluded.r2_key, preview_text = excluded.preview_text, updated_at = excluded.updated_at`,
    ).bind(
        appId,
        storyId,
        chapterNo,
        write.title,
        write.wordCount,
        write.status,
        write.reviewedBy,
        write.reviewedAt,
        write.publishAt,
        write.r2Key,
        write.previewText,
        now,
        now,
    )
}

export async function readChapterBody(bucket: R2Bucket, key: string): Promise<string | null> {
    const object = await bucket.get(key)
    return object ? object.text() : null
}
