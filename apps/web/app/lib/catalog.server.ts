import type {
    ChapterMeta,
    ChapterPayload,
    CommentItem,
    HomePayload,
    Paginated,
    StoryDetail,
    StoryQuery,
    StorySummary,
} from '@truyen/shared'
import { ApiError } from '@truyen/shared'
import { apiEnabled, apiFetch, isUnavailable } from './api.server'
import { seedChapter, seedHome, seedList, seedStory } from './seed.server'

export type StoryPage = { story: StoryDetail, chapters: ChapterMeta[] }

/** Tries the Worker first; falls back to the bundled seed catalog when the API is unavailable. */
async function withFallback<T>(remote: () => Promise<T>, local: () => T): Promise<T> {
    if (!apiEnabled()) {
        return local()
    }
    try {
        return await remote()
    }
    catch (error: unknown) {
        if (isUnavailable(error)) {
            console.error(JSON.stringify({ event: 'catalog_fallback', message: String(error) }))
            return local()
        }
        throw error
    }
}

function toQueryString(query: StoryQuery): string {
    const params = new URLSearchParams()
    Object.entries(query).forEach(([key, value]) => {
        if (value !== undefined && value !== '') {
            params.set(key, String(value))
        }
    })
    const value = params.toString()
    return value ? `?${value}` : ''
}

export function getHome(): Promise<HomePayload> {
    return withFallback(() => apiFetch<HomePayload>('catalog/home'), seedHome)
}

export function listStories(query: StoryQuery): Promise<Paginated<StorySummary>> {
    return withFallback(
        () => apiFetch<Paginated<StorySummary>>(`catalog/stories${toQueryString(query)}`),
        () => seedList(query),
    )
}

export async function getStory(slug: string): Promise<StoryPage | null> {
    try {
        return await withFallback(
            () => apiFetch<StoryPage>(`catalog/stories/${encodeURIComponent(slug)}`),
            () => seedStory(slug),
        )
    }
    catch (error: unknown) {
        if (error instanceof ApiError && error.code === 'NOT_FOUND') {
            return null
        }
        throw error
    }
}

export async function getPublicChapter(slug: string, chapterNo: number): Promise<ChapterPayload | null> {
    try {
        return await withFallback(
            () => apiFetch<ChapterPayload>(`catalog/stories/${encodeURIComponent(slug)}/chapters/${chapterNo}`),
            () => seedChapter(slug, chapterNo),
        )
    }
    catch (error: unknown) {
        if (error instanceof ApiError && error.code === 'NOT_FOUND') {
            return null
        }
        throw error
    }
}

export function getMemberChapter(token: string, slug: string, chapterNo: number): Promise<ChapterPayload> {
    return apiFetch<ChapterPayload>(`me/stories/${encodeURIComponent(slug)}/chapters/${chapterNo}`, { token })
}

export async function getComments(slug: string, chapterNo: number): Promise<CommentItem[]> {
    if (!apiEnabled()) {
        return []
    }
    try {
        const result = await apiFetch<{ items: CommentItem[] }>(
            `catalog/stories/${encodeURIComponent(slug)}/comments?chapter=${chapterNo}`,
        )
        return result.items
    }
    catch (error: unknown) {
        if (isUnavailable(error)) {
            return []
        }
        throw error
    }
}
