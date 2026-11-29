import type { AppId, HomePayload, StoryQuery } from '@truyen/shared'
import type { StoryRow } from './stories.ts'
import { normalizeSearch } from '@truyen/shared'
import { escapeLike } from './rows.ts'
import { STORY_COLUMNS, toSummary } from './stories.ts'

export const DEFAULT_PAGE_SIZE = 20

/** Fixed ORDER BY clauses; the client only picks a key, never SQL. */
const SORTS: Readonly<Record<NonNullable<StoryQuery['sort']>, string>> = {
    updated: 'updated_at DESC',
    views: 'views DESC',
    rating: '(rating_sum / MAX(rating_count, 1)) DESC, rating_count DESC',
    new: 'created_at DESC',
}

type Filter = {
    clause: string
    params: readonly unknown[]
}

function storyFilters(appId: AppId, query: StoryQuery): Filter[] {
    const search = query.q ? normalizeSearch(query.q) : ''
    const optional: Array<Filter | null> = [
        query.genre
            ? { clause: 'EXISTS (SELECT 1 FROM json_each(genres_json) WHERE value = ?)', params: [query.genre] }
            : null,
        query.tag
            ? { clause: 'EXISTS (SELECT 1 FROM json_each(tags_json) WHERE value = ?)', params: [query.tag] }
            : null,
        query.status ? { clause: 'status = ?', params: [query.status] } : null,
        query.audience ? { clause: 'audience = ?', params: [query.audience] } : null,
        search ? { clause: `search_text LIKE ? ESCAPE '\\'`, params: [`%${escapeLike(search)}%`] } : null,
    ]
    const base: Filter[] = [
        { clause: 'app_id = ?', params: [appId] },
        { clause: 'chapter_count > 0', params: [] },
    ]
    return [...base, ...optional.filter((filter): filter is Filter => filter !== null)]
}

export async function searchStories(
    db: D1Database,
    appId: AppId,
    query: StoryQuery,
): Promise<{ rows: StoryRow[], total: number, page: number, pageSize: number }> {
    const filters = storyFilters(appId, query)
    const where = filters.map(filter => filter.clause).join(' AND ')
    const params = filters.flatMap(filter => filter.params)
    const page = query.page ?? 1
    const pageSize = query.pageSize ?? DEFAULT_PAGE_SIZE
    const order = SORTS[query.sort ?? 'updated']
    const [list, count] = await Promise.all([
        db.prepare(`SELECT ${STORY_COLUMNS} FROM stories WHERE ${where} ORDER BY ${order} LIMIT ? OFFSET ?`)
            .bind(...params, pageSize, (page - 1) * pageSize)
            .all<StoryRow>(),
        db.prepare(`SELECT COUNT(*) AS total FROM stories WHERE ${where}`)
            .bind(...params)
            .first<{ total: number }>(),
    ])
    return { rows: list.results, total: count?.total ?? 0, page, pageSize }
}

async function topStories(db: D1Database, appId: AppId, extra: string, order: string, limit: number): Promise<StoryRow[]> {
    const result = await db.prepare(
        `SELECT ${STORY_COLUMNS} FROM stories
          WHERE app_id = ? AND chapter_count > 0 ${extra}
          ORDER BY ${order} LIMIT ?`,
    ).bind(appId, limit).all<StoryRow>()
    return result.results
}

export async function homeLists(db: D1Database, appId: AppId): Promise<HomePayload> {
    const [featured, latest, completed, byViews, byRating] = await Promise.all([
        topStories(db, appId, 'AND rating_count > 0', 'rating_count DESC, updated_at DESC', 6),
        topStories(db, appId, '', 'updated_at DESC', 12),
        topStories(db, appId, `AND status = 'completed'`, 'views DESC', 12),
        topStories(db, appId, '', 'views DESC', 10),
        topStories(db, appId, 'AND rating_count > 0', SORTS.rating, 10),
    ])
    const fallbackFeatured = featured.length > 0 ? featured : latest.slice(0, 6)
    return {
        featured: fallbackFeatured.map(toSummary),
        latest: latest.map(toSummary),
        completed: completed.map(toSummary),
        ranking: { views: byViews.map(toSummary), rating: byRating.map(toSummary) },
    }
}
