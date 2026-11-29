import type { ChapterAccess, ChapterPayload } from '@truyen/shared'
import type { RequestContext } from '../context.ts'
import type { ChapterRow } from '../repo/chapters.ts'
import type { StoryRow } from '../repo/stories.ts'
import { ApiError, splitParagraphs } from '@truyen/shared'
import { requireBucket } from '../guards/killswitch.ts'
import { findChapter, isChapterPublic, neighbours, readChapterBody, toChapterMeta } from '../repo/chapters.ts'
import { findStoryBySlug } from '../repo/stories.ts'

export type ChapterTarget = {
    story: StoryRow
    chapter: ChapterRow
}

type Visibility = { includeDrafts: boolean }

/** Public readers only see stories with at least one published chapter. */
export async function requireStory(ctx: RequestContext, slug: string, visibility: Visibility): Promise<StoryRow> {
    const story = await findStoryBySlug(ctx.db, ctx.appId, slug)
    if (!story || (!visibility.includeDrafts && story.chapter_count === 0)) {
        throw new ApiError('NOT_FOUND', 'Story not found')
    }
    return story
}

/** Drafts and chapters scheduled in the future are hidden unless `includeDrafts` (admin). */
export async function requireChapterTarget(
    ctx: RequestContext,
    slug: string,
    chapterNo: number,
    visibility: Visibility,
): Promise<ChapterTarget> {
    const story = await requireStory(ctx, slug, visibility)
    const chapter = await findChapter(ctx.db, ctx.appId, story.story_id, chapterNo)
    if (!chapter || (!visibility.includeDrafts && !isChapterPublic(chapter, ctx.now))) {
        throw new ApiError('NOT_FOUND', 'Chapter not found')
    }
    return { story, chapter }
}

export async function fullChapterBody(ctx: RequestContext, chapter: ChapterRow): Promise<string> {
    const body = await readChapterBody(requireBucket(ctx.env), chapter.r2_key)
    if (body === null) {
        ctx.deps.logger.error('chapter_body_missing', { appId: ctx.appId, chapterNo: chapter.chapter_no })
        throw new ApiError('NOT_FOUND', 'Chapter content is not available')
    }
    return body
}

async function paragraphsFor(ctx: RequestContext, chapter: ChapterRow, access: ChapterAccess): Promise<string[]> {
    if (access === 'locked') {
        return splitParagraphs(chapter.preview_text).slice(0, ctx.market.previewParagraphs)
    }
    return splitParagraphs(await fullChapterBody(ctx, chapter))
}

/** Locked chapters only ever expose the stored preview; full text is read from R2 otherwise. */
export async function buildChapterPayload(
    ctx: RequestContext,
    target: ChapterTarget,
    access: ChapterAccess,
    price: number,
    visibility: Visibility,
): Promise<ChapterPayload> {
    const { story, chapter } = target
    const [paragraphs, around] = await Promise.all([
        paragraphsFor(ctx, chapter, access),
        neighbours(ctx.db, ctx.appId, story.story_id, chapter.chapter_no, { ...visibility, now: ctx.now }),
    ])
    return {
        story: {
            storyId: story.story_id,
            slug: story.slug,
            title: story.title,
            author: story.author,
            chapterCount: story.chapter_count,
            aiLabel: story.ai_label,
            coverHue: story.cover_hue,
        },
        chapter: toChapterMeta(chapter, story.free_chapters),
        access,
        paragraphs,
        price,
        prev: around.prev,
        next: around.next,
    }
}
