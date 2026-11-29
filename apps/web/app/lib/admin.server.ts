import type { ChapterMeta, ChapterStatus, StoryDetail } from '@truyen/shared'
import { ApiError } from '@truyen/shared'
import { data, redirect } from 'react-router'
import { apiEnabled, apiFetch } from './api.server'
import { paths } from './market'
import { withAuth } from './session.server'
import { loadMe } from './user.server'

export type AdminChapterMeta = ChapterMeta & { status: ChapterStatus, reviewedBy: string }

export type AdminStoryPage = {
    story: StoryDetail
    chapters: AdminChapterMeta[]
}

export type AdminChapterPage = {
    chapter: AdminChapterMeta
    body: string
}

/** Every admin loader/action goes through here: API must be on and the reader must be an admin. */
export async function requireAdmin(request: Request, returnPath: string): Promise<void> {
    if (!apiEnabled()) {
        throw data({ message: 'API disabled' }, { status: 503 })
    }
    const { me } = await loadMe(request)
    if (!me) {
        throw redirect(paths.signIn(returnPath))
    }
    if (me.user.role !== 'admin') {
        throw data({ message: 'Forbidden' }, { status: 403 })
    }
}

export async function adminCall<T>(
    request: Request,
    path: string,
    init: { method?: 'GET' | 'POST' | 'PUT', body?: unknown } = {},
): Promise<{ result: T, headers: Headers }> {
    const { data: result, headers } = await withAuth(request, token => apiFetch<T>(`admin/${path}`, { ...init, token, timeoutMs: 15_000 }))
    return { result, headers }
}

export function adminError(error: unknown) {
    if (error instanceof Response) {
        throw error
    }
    const message = error instanceof ApiError
        ? `${error.code}: ${error.message}`
        : error instanceof Error ? error.message : 'Unexpected error'
    return data({ ok: false as const, message }, { status: 400 })
}

export function parseList(value: FormDataEntryValue | null): string[] {
    return String(value ?? '')
        .split(',')
        .map(item => item.trim())
        .filter(Boolean)
}
