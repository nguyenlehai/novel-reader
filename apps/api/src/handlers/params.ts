import type { RequestContext } from '../context.ts'
import { ApiError } from '@truyen/shared'

const SLUG = /^[a-z0-9-]{1,120}$/
const MAX_CHAPTER_NO = 100_000

export function slugParam(ctx: RequestContext): string {
    const slug = ctx.params.slug ?? ''
    if (!SLUG.test(slug)) {
        throw new ApiError('NOT_FOUND', 'Story not found')
    }
    return slug
}

export function positiveIntOrNull(value: string | null | undefined, max: number): number | null {
    if (!value || !/^\d{1,9}$/.test(value)) {
        return null
    }
    const parsed = Number(value)
    return parsed >= 1 && parsed <= max ? parsed : null
}

export function chapterNoParam(ctx: RequestContext): number {
    const chapterNo = positiveIntOrNull(ctx.params.no, MAX_CHAPTER_NO)
    if (chapterNo === null) {
        throw new ApiError('NOT_FOUND', 'Chapter not found')
    }
    return chapterNo
}

export function optionalChapterQuery(ctx: RequestContext): number | null {
    const raw = ctx.url.searchParams.get('chapter')
    if (raw === null || raw === '') {
        return null
    }
    const chapterNo = positiveIntOrNull(raw, MAX_CHAPTER_NO)
    if (chapterNo === null) {
        throw new ApiError('VALIDATION', 'chapter must be a positive integer')
    }
    return chapterNo
}
