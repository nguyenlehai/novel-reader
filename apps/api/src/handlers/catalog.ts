import type { RequestContext } from '../context.ts'
import { chapterPrice, isFreeChapter, storyQuerySchema } from '@truyen/shared'
import { validate } from '../http.ts'
import { listChapters, toChapterMeta } from '../repo/chapters.ts'
import { listComments } from '../repo/comments.ts'
import { toDetail, toSummary } from '../repo/stories.ts'
import { homeLists, searchStories } from '../repo/story-query.ts'
import { buildChapterPayload, requireChapterTarget, requireStory } from './chapter-view.ts'
import { chapterNoParam, optionalChapterQuery, slugParam } from './params.ts'

const PUBLIC = { includeDrafts: false }
const QUERY_KEYS = ['genre', 'tag', 'status', 'audience', 'sort', 'q', 'page', 'pageSize'] as const

export async function health(ctx: RequestContext): Promise<unknown> {
    return { status: 'ok', appId: ctx.appId, serverTime: ctx.now }
}

export async function home(ctx: RequestContext): Promise<unknown> {
    return homeLists(ctx.db, ctx.appId)
}

export async function stories(ctx: RequestContext): Promise<unknown> {
    const raw = Object.fromEntries(QUERY_KEYS.flatMap((key) => {
        const value = ctx.url.searchParams.get(key)
        return value === null || value === '' ? [] : [[key, value]]
    }))
    const query = validate(raw, storyQuerySchema)
    const result = await searchStories(ctx.db, ctx.appId, query)
    return { items: result.rows.map(toSummary), page: result.page, pageSize: result.pageSize, total: result.total }
}

export async function storyDetail(ctx: RequestContext): Promise<unknown> {
    const story = await requireStory(ctx, slugParam(ctx), PUBLIC)
    const chapters = await listChapters(ctx.db, ctx.appId, story.story_id, { includeDrafts: false, now: ctx.now })
    return {
        story: toDetail(story),
        chapters: chapters.map(row => toChapterMeta(row, story.free_chapters)),
    }
}

/** Anonymous chapter read: free chapters in full, locked ones as preview plus price. */
export async function chapter(ctx: RequestContext): Promise<unknown> {
    const target = await requireChapterTarget(ctx, slugParam(ctx), chapterNoParam(ctx), PUBLIC)
    const rules = { freeChapters: target.story.free_chapters, memberIncluded: target.story.member_included === 1 }
    const access = isFreeChapter(rules, target.chapter.chapter_no) ? 'free' : 'locked'
    const price = access === 'free' ? 0 : chapterPrice(ctx.market, target.chapter.word_count, false)
    return buildChapterPayload(ctx, target, access, price, PUBLIC)
}

export async function comments(ctx: RequestContext): Promise<unknown> {
    const story = await requireStory(ctx, slugParam(ctx), PUBLIC)
    return { items: await listComments(ctx.db, ctx.appId, story.story_id, optionalChapterQuery(ctx)) }
}
