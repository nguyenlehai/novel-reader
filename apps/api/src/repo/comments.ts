import type { AppId, CommentItem } from '@truyen/shared'
import { randomId } from '../lib/crypto.ts'

type CommentRow = {
    comment_id: string
    chapter_no: number
    body: string
    created_at: number
    display_name: string
}

const COMMENT_LIMIT = 50

function toComment(row: CommentRow): CommentItem {
    return {
        commentId: row.comment_id,
        chapterNo: row.chapter_no,
        displayName: row.display_name,
        body: row.body,
        createdAt: row.created_at,
    }
}

export async function listComments(
    db: D1Database,
    appId: AppId,
    storyId: string,
    chapterNo: number | null,
): Promise<CommentItem[]> {
    const chapterFilter = chapterNo === null ? '' : 'AND c.chapter_no = ?'
    const chapterParams = chapterNo === null ? [] : [chapterNo]
    const result = await db.prepare(
        `SELECT c.comment_id, c.chapter_no, c.body, c.created_at, u.display_name
           FROM comments c
           JOIN users u ON u.app_id = c.app_id AND u.user_id = c.user_id
          WHERE c.app_id = ? AND c.story_id = ? ${chapterFilter}
            AND c.deleted_at IS NULL AND u.deleted_at IS NULL
          ORDER BY c.created_at DESC LIMIT ?`,
    ).bind(appId, storyId, ...chapterParams, COMMENT_LIMIT).all<CommentRow>()
    return result.results.map(toComment)
}

export async function insertComment(
    db: D1Database,
    input: { appId: AppId, storyId: string, chapterNo: number, userId: string, displayName: string, body: string },
    now: number,
): Promise<CommentItem> {
    const commentId = randomId()
    await db.prepare(
        `INSERT INTO comments (app_id, comment_id, story_id, chapter_no, user_id, body, created_at, deleted_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, NULL)`,
    ).bind(input.appId, commentId, input.storyId, input.chapterNo, input.userId, input.body, now).run()
    return { commentId, chapterNo: input.chapterNo, displayName: input.displayName, body: input.body, createdAt: now }
}
