import type { ChapterPayload, CommentItem, UnlockResult } from '@truyen/shared'
import { ApiError, commentSchema, parseChapterSlug, unlockSchema } from '@truyen/shared'
import { data, redirect } from 'react-router'
import { apiEnabled, apiFetch } from './api.server'
import { getComments, getMemberChapter, getPublicChapter } from './catalog.server'
import { market, paths } from './market'
import { hasSession, withAuth } from './session.server'

export type ChapterLoaderResult = {
    payload: ChapterPayload
    comments: CommentItem[]
    headers: Headers
}

export function parseChapterParam(value: string | undefined): number {
    const chapterNo = value ? parseChapterSlug(market.routes.chapterPrefix, value) : null
    if (!chapterNo) {
        throw data(null, { status: 404 })
    }
    return chapterNo
}

/** Public chapter first; signed-in readers get the entitlement-checked version from the API. */
export async function loadChapter(request: Request, slug: string, chapterNo: number): Promise<ChapterLoaderResult> {
    const publicPayload = await getPublicChapter(slug, chapterNo)
    if (!publicPayload) {
        throw data(null, { status: 404 })
    }
    const comments = await getComments(slug, chapterNo)
    if (publicPayload.access !== 'locked' || !apiEnabled() || !(await hasSession(request))) {
        return { payload: publicPayload, comments, headers: new Headers() }
    }
    try {
        const { data: payload, headers } = await withAuth(request, token => getMemberChapter(token, slug, chapterNo))
        return { payload, comments, headers }
    }
    catch (error: unknown) {
        if (!(error instanceof ApiError) || error.code !== 'AUTH_REQUIRED') {
            console.error(JSON.stringify({ event: 'member_chapter_failed', message: String(error) }))
        }
        return { payload: publicPayload, comments, headers: new Headers() }
    }
}

export type ChapterActionResult = { ok: boolean, message?: string }

function messageFor(error: unknown): string {
    if (error instanceof ApiError) {
        if (error.code === 'INSUFFICIENT_BALANCE') {
            return market.id === 'vn' ? 'Không đủ Linh Thạch.' : 'Not enough coins.'
        }
        if (error.code === 'CONFLICT') {
            return market.id === 'vn' ? 'Lượt miễn phí chưa hồi, thử lại sau.' : 'Your free pass is still recharging.'
        }
        if (error.code === 'REMOTE_PAUSED') {
            return market.id === 'vn' ? 'Ví đang bảo trì.' : 'Payments are paused.'
        }
        return error.message
    }
    return market.id === 'vn' ? 'Có lỗi xảy ra, thử lại sau.' : 'Something went wrong. Please try again.'
}

export async function handleChapterAction(request: Request, slug: string, chapterNo: number) {
    const form = await request.formData()
    const intent = String(form.get('intent') ?? '')
    if (!(await hasSession(request))) {
        throw redirect(paths.signIn(paths.chapter(slug, chapterNo)))
    }
    try {
        if (intent === 'unlock') {
            const input = unlockSchema.parse({ slug, chapterNo, method: form.get('method') })
            const idempotencyKey = String(form.get('idempotencyKey') ?? '').slice(0, 120)
            const { headers } = await withAuth(request, token => apiFetch<UnlockResult>('me/unlock', {
                method: 'POST',
                body: input,
                token,
                idempotencyKey,
            }))
            return data<ChapterActionResult>({ ok: true }, { headers })
        }
        if (intent === 'comment') {
            const input = commentSchema.parse({ slug, chapterNo, body: form.get('body') })
            const { headers } = await withAuth(request, token => apiFetch('me/comments', { method: 'POST', body: input, token }))
            return data<ChapterActionResult>({ ok: true }, { headers })
        }
        return data<ChapterActionResult>({ ok: false, message: 'Unknown action' }, { status: 400 })
    }
    catch (error: unknown) {
        if (error instanceof ApiError && error.code === 'AUTH_REQUIRED') {
            throw redirect(paths.signIn(paths.chapter(slug, chapterNo)))
        }
        return data<ChapterActionResult>({ ok: false, message: messageFor(error) }, { status: 400 })
    }
}
