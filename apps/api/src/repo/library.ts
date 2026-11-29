import type { AppId, LibraryItem, LibraryUpdateInput } from '@truyen/shared'
import type { StoryRow } from './stories.ts'
import { flag } from './rows.ts'
import { STORY_COLUMNS, toSummary } from './stories.ts'

type LibraryRow = StoryRow & {
    last_chapter_no: number
    progress: number
    followed: number
    library_updated_at: number
}

const PREFIXED_STORY_COLUMNS = STORY_COLUMNS.split(',').map(column => `s.${column.trim()}`).join(', ')

function toLibraryItem(row: LibraryRow): LibraryItem {
    return {
        story: toSummary(row),
        lastChapterNo: row.last_chapter_no,
        progress: row.progress,
        followed: row.followed === 1,
        updatedAt: row.library_updated_at,
    }
}

const LIBRARY_SELECT = `SELECT ${PREFIXED_STORY_COLUMNS}, l.last_chapter_no, l.progress, l.followed,
         l.updated_at AS library_updated_at
    FROM library l
    JOIN stories s ON s.app_id = l.app_id AND s.story_id = l.story_id`

export async function listLibrary(db: D1Database, appId: AppId, userId: string): Promise<LibraryItem[]> {
    const result = await db.prepare(
        `${LIBRARY_SELECT} WHERE l.app_id = ? AND l.user_id = ? ORDER BY l.updated_at DESC LIMIT 300`,
    ).bind(appId, userId).all<LibraryRow>()
    return result.results.map(toLibraryItem)
}

/** Upsert; omitted progress/followed keep the stored value (new rows default to 0/false). */
export async function saveLibraryItem(
    db: D1Database,
    appId: AppId,
    userId: string,
    storyId: string,
    input: LibraryUpdateInput,
    now: number,
): Promise<LibraryItem | null> {
    const progress = input.progress ?? null
    const followed = input.followed === undefined ? null : flag(input.followed)
    await db.prepare(
        `INSERT INTO library (app_id, user_id, story_id, last_chapter_no, progress, followed, updated_at)
         VALUES (?, ?, ?, ?, COALESCE(?, 0), COALESCE(?, 0), ?)
         ON CONFLICT (app_id, user_id, story_id) DO UPDATE SET
           last_chapter_no = excluded.last_chapter_no,
           progress = COALESCE(?, library.progress),
           followed = COALESCE(?, library.followed),
           updated_at = excluded.updated_at`,
    ).bind(appId, userId, storyId, input.lastChapterNo, progress, followed, now, progress, followed).run()
    const row = await db.prepare(`${LIBRARY_SELECT} WHERE l.app_id = ? AND l.user_id = ? AND l.story_id = ?`)
        .bind(appId, userId, storyId)
        .first<LibraryRow>()
    return row ? toLibraryItem(row) : null
}
