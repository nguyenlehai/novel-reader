import type { ChapterPayload } from '@truyen/shared'
import { useEffect } from 'react'
import { useFetcher, useNavigate } from 'react-router'
import { saveLocalProgress } from '~/lib/local-library'
import { paths } from '~/lib/market'
import { track } from '~/lib/tracking'

const SYNC_EVERY_MS = 60_000

type Options = {
    payload: ChapterPayload
    coverHue: number
    signedIn: boolean
}

/** Saves progress on the device, syncs reading time for signed-in readers, and binds ←/→ keys. */
export function useReadingProgress({ payload, coverHue, signedIn }: Options): void {
    const fetcher = useFetcher()
    const navigate = useNavigate()
    const { story, chapter, prev, next, access } = payload
    const readable = access !== 'locked'

    useEffect(() => {
        saveLocalProgress({
            slug: story.slug,
            title: story.title,
            author: story.author,
            coverHue,
            lastChapterNo: chapter.chapterNo,
        })
        track(chapter.chapterNo === 1 ? 'ViewContent' : 'ReadChapter', { contentId: story.storyId })
    }, [story.slug, story.title, story.author, story.storyId, chapter.chapterNo, coverHue])

    useEffect(() => {
        if (!signedIn || !readable) {
            return
        }
        const startedAt = Date.now()
        const sync = (seconds: number) => fetcher.submit(
            { slug: story.slug, chapterNo: String(chapter.chapterNo), seconds: String(seconds) },
            { method: 'post', action: '/reader/progress' },
        )
        const timer = window.setInterval(() => {
            if (document.visibilityState === 'visible') {
                sync(SYNC_EVERY_MS / 1000)
            }
        }, SYNC_EVERY_MS)
        return () => {
            window.clearInterval(timer)
            const elapsed = Math.round((Date.now() - startedAt) / 1000) % (SYNC_EVERY_MS / 1000)
            if (elapsed >= 5) {
                sync(elapsed)
            }
        }
        // fetcher.submit is stable across renders for a mounted fetcher.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [signedIn, readable, story.slug, chapter.chapterNo])

    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            const target = event.target as HTMLElement | null
            if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) {
                return
            }
            if (event.key === 'ArrowLeft' && prev) {
                navigate(paths.chapter(story.slug, prev))
            }
            if (event.key === 'ArrowRight' && next && readable) {
                navigate(paths.chapter(story.slug, next))
            }
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
    }, [navigate, prev, next, readable, story.slug])
}
