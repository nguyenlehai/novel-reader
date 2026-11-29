import type { AdminChapterInput } from '@truyen/shared'
import type { RequestContext } from '../context.ts'
import type { ChapterWrite } from '../repo/chapters.ts'
import type { StoryRow } from '../repo/stories.ts'
import { adminChapterSchema, adminStorySchema, ApiError } from '@truyen/shared'
import { z } from 'zod'
import { buildPreviewText, chapterR2Key, chapterWordCount, normalizeBody } from '../content/chapter-text.ts'
import { requireBucket } from '../guards/killswitch.ts'
import { parseJsonBody } from '../http.ts'
import { randomId } from '../lib/crypto.ts'
import { findChapter, listChapters, toAdminChapterMeta, upsertChapterStatement } from '../repo/chapters.ts'
import {
    findStoryBySlug,
    insertStory,
    listAllStories,
    refreshStoryStatsStatement,
    toDetail,
    updateStory,
} from '../repo/stories.ts'
import { fullChapterBody, requireStory } from './chapter-view.ts'
import { chapterNoParam, slugParam } from './params.ts'

const ADMIN = { includeDrafts: true }

const chapterInputSchema = adminChapterSchema.extend({
    publishAt: z.number().int().positive().nullable().optional(),
})

type ChapterInput = AdminChapterInput & { publishAt?: number | null }

async function requireStoryForAdmin(ctx: RequestContext): Promise<StoryRow> {
    return requireStory(ctx, slugParam(ctx), ADMIN)
}

export async function listStoriesAdmin(ctx: RequestContext): Promise<unknown> {
    const rows = await listAllStories(ctx.db, ctx.appId)
    return { items: rows.map(toDetail) }
}

export async function createStory(ctx: RequestContext): Promise<unknown> {
    const input = parseJsonBody(ctx.rawBody, adminStorySchema)
    if (await findStoryBySlug(ctx.db, ctx.appId, input.slug)) {
        throw new ApiError('CONFLICT', 'A story with this slug already exists')
    }
    await insertStory(ctx.db, ctx.appId, randomId(), input, ctx.now)
    const created = await findStoryBySlug(ctx.db, ctx.appId, input.slug)
    return { story: created ? toDetail(created) : null }
}

export async function getStoryAdmin(ctx: RequestContext): Promise<unknown> {
    const story = await requireStoryForAdmin(ctx)
    const chapters = await listChapters(ctx.db, ctx.appId, story.story_id, { includeDrafts: true, now: ctx.now })
    return { story: toDetail(story), chapters: chapters.map(row => toAdminChapterMeta(row, story.free_chapters)) }
}

export async function updateStoryAdmin(ctx: RequestContext): Promise<unknown> {
    const story = await requireStoryForAdmin(ctx)
    const input = parseJsonBody(ctx.rawBody, adminStorySchema)
    if (input.slug !== story.slug && (await findStoryBySlug(ctx.db, ctx.appId, input.slug))) {
        throw new ApiError('CONFLICT', 'A story with this slug already exists')
    }
    await updateStory(ctx.db, ctx.appId, story.story_id, input, ctx.now)
    const updated = await findStoryBySlug(ctx.db, ctx.appId, input.slug)
    return { story: updated ? toDetail(updated) : null }
}

export async function getChapterAdmin(ctx: RequestContext): Promise<unknown> {
    const story = await requireStoryForAdmin(ctx)
    const chapter = await findChapter(ctx.db, ctx.appId, story.story_id, chapterNoParam(ctx))
    if (!chapter) {
        throw new ApiError('NOT_FOUND', 'Chapter not found')
    }
    return { chapter: toAdminChapterMeta(chapter, story.free_chapters), body: await fullChapterBody(ctx, chapter) }
}

/** Published chapters need a named human reviewer (AdSense manual-review policy). */
function chapterWrite(ctx: RequestContext, input: ChapterInput, r2Key: string, body: string): ChapterWrite {
    const reviewer = input.reviewedBy.trim()
    if (input.status === 'published' && !reviewer) {
        throw new ApiError('VALIDATION', 'reviewedBy: a published chapter requires a human reviewer')
    }
    const previewText = buildPreviewText(body, ctx.market.previewParagraphs)
    if (!previewText) {
        throw new ApiError('VALIDATION', 'body: chapter has no paragraphs')
    }
    return {
        title: input.title,
        wordCount: chapterWordCount(body),
        status: input.status,
        reviewedBy: reviewer || null,
        reviewedAt: reviewer ? ctx.now : null,
        publishAt: input.publishAt ?? null,
        r2Key,
        previewText,
    }
}

/** PUT admin/stories/:slug/chapters/:no — body to R2, metadata and story stats to D1. */
export async function putChapterAdmin(ctx: RequestContext): Promise<unknown> {
    const story = await requireStoryForAdmin(ctx)
    const chapterNo = chapterNoParam(ctx)
    const input = parseJsonBody(ctx.rawBody, chapterInputSchema)
    const body = normalizeBody(input.body)
    const r2Key = chapterR2Key(ctx.appId, story.story_id, chapterNo)
    const write = chapterWrite(ctx, input, r2Key, body)
    await requireBucket(ctx.env).put(r2Key, body, { httpMetadata: { contentType: 'text/plain; charset=utf-8' } })
    await ctx.db.batch([
        upsertChapterStatement(ctx.db, ctx.appId, story.story_id, chapterNo, write, ctx.now),
        refreshStoryStatsStatement(ctx.db, ctx.appId, story.story_id, ctx.now),
    ])
    const saved = await findChapter(ctx.db, ctx.appId, story.story_id, chapterNo)
    return { chapter: saved ? toAdminChapterMeta(saved, story.free_chapters) : null }
}
