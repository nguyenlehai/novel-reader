import { countWords, normalizeSearch, splitParagraphs } from '@truyen/shared'

export type SearchableStory = {
    title: string
    author: string
    genres: readonly string[]
    tags: readonly string[]
}

/** Accent-insensitive haystack stored in stories.search_text. */
export function buildSearchText(story: SearchableStory): string {
    return normalizeSearch([story.title, story.author, ...story.genres, ...story.tags].join(' ')).slice(0, 2000)
}

/** The first `paragraphs` paragraphs, stored in D1 so locked chapters never read R2. */
export function buildPreviewText(body: string, paragraphs: number): string {
    return splitParagraphs(body).slice(0, paragraphs).join('\n\n')
}

export function normalizeBody(body: string): string {
    return body.replace(/\r\n/g, '\n').trim()
}

export function chapterWordCount(body: string): number {
    return countWords(body)
}

export function chapterR2Key(appId: string, storyId: string, chapterNo: number): string {
    return `${appId}/${storyId}/${chapterNo}.txt`
}
