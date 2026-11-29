import type {
    ChapterMeta,
    ChapterPayload,
    HomePayload,
    Paginated,
    StoryDetail,
    StoryQuery,
    StorySummary,
} from '@truyen/shared'
import {
    chapterAccess,
    chapterPrice,
    countWords,
    isFreeChapter,
    normalizeSearch,
    splitParagraphs,
} from '@truyen/shared'
import { market } from './market'

type SeedChapter = { chapterNo: number, title: string, body: string }
type SeedStory = Omit<StoryDetail, 'chapterCount' | 'wordCount'> & { chapters: SeedChapter[] }
type SeedFile = { market: string, stories: SeedStory[] }

type IndexedStory = {
    detail: StoryDetail
    chapters: readonly (SeedChapter & { wordCount: number })[]
}

const seedModules = import.meta.glob<SeedFile>('../data/seed-*.json', { eager: true, import: 'default' })

function loadIndex(): readonly IndexedStory[] {
    const file = Object.values(seedModules).find(seed => seed.market === market.id)
    if (!file) {
        return []
    }
    return file.stories.map((story) => {
        const chapters = [...story.chapters]
            .sort((a, b) => a.chapterNo - b.chapterNo)
            .map(chapter => ({ ...chapter, wordCount: countWords(chapter.body) }))
        const { chapters: _omit, ...rest } = story
        return {
            detail: {
                ...rest,
                chapterCount: chapters.length,
                wordCount: chapters.reduce((sum, chapter) => sum + chapter.wordCount, 0),
            },
            chapters,
        }
    })
}

const INDEX = loadIndex()

function summary(detail: StoryDetail): StorySummary {
    const { freeChapters: _f, memberIncluded: _m, contentWarnings: _c, rightsNote: _r, ...rest } = detail
    return rest
}

function byDesc<T>(pick: (item: T) => number) {
    return (a: T, b: T): number => pick(b) - pick(a)
}

function allSummaries(): StorySummary[] {
    return INDEX.map(entry => summary(entry.detail))
}

export function seedHome(): HomePayload {
    const stories = allSummaries()
    return {
        featured: [...stories].sort(byDesc(story => story.rating * story.ratingCount)).slice(0, 5),
        latest: [...stories].sort(byDesc(story => story.updatedAt)).slice(0, 12),
        completed: stories.filter(story => story.status === 'completed').slice(0, 8),
        ranking: {
            views: [...stories].sort(byDesc(story => story.views)).slice(0, 10),
            rating: [...stories].sort(byDesc(story => story.rating)).slice(0, 10),
        },
    }
}

function matchesQuery(story: StorySummary, query: StoryQuery): boolean {
    if (query.genre && !story.genres.includes(query.genre)) {
        return false
    }
    if (query.tag && !story.tags.includes(query.tag)) {
        return false
    }
    if (query.status && story.status !== query.status) {
        return false
    }
    if (query.audience && query.audience !== 'all' && story.audience !== query.audience) {
        return false
    }
    if (query.q) {
        const needle = normalizeSearch(query.q)
        const haystack = normalizeSearch(`${story.title} ${story.author} ${story.tags.join(' ')}`)
        return haystack.includes(needle)
    }
    return true
}

const SORTERS: Record<NonNullable<StoryQuery['sort']>, (a: StorySummary, b: StorySummary) => number> = {
    updated: byDesc(story => story.updatedAt),
    views: byDesc(story => story.views),
    rating: byDesc(story => story.rating),
    new: byDesc(story => story.updatedAt),
}

export function seedList(query: StoryQuery): Paginated<StorySummary> {
    const page = query.page ?? 1
    const pageSize = query.pageSize ?? 24
    const filtered = allSummaries()
        .filter(story => matchesQuery(story, query))
        .sort(SORTERS[query.sort ?? 'updated'])
    const start = (page - 1) * pageSize
    return { items: filtered.slice(start, start + pageSize), page, pageSize, total: filtered.length }
}

function findStory(slug: string): IndexedStory | undefined {
    return INDEX.find(entry => entry.detail.slug === slug)
}

export function seedStory(slug: string): { story: StoryDetail, chapters: ChapterMeta[] } | null {
    const entry = findStory(slug)
    if (!entry) {
        return null
    }
    const chapters = entry.chapters.map(chapter => ({
        chapterNo: chapter.chapterNo,
        title: chapter.title,
        wordCount: chapter.wordCount,
        publishedAt: entry.detail.updatedAt,
        isFree: isFreeChapter(entry.detail, chapter.chapterNo),
    }))
    return { story: entry.detail, chapters }
}

/** Public (anonymous) chapter view: locked chapters only expose a short preview. */
export function seedChapter(slug: string, chapterNo: number): ChapterPayload | null {
    const entry = findStory(slug)
    const chapter = entry?.chapters.find(item => item.chapterNo === chapterNo)
    if (!entry || !chapter) {
        return null
    }
    const access = chapterAccess(entry.detail, chapterNo, { isMember: false, isUnlocked: false })
    const paragraphs = splitParagraphs(chapter.body)
    const { storyId, slug: storySlug, title, author, chapterCount, aiLabel, coverHue } = entry.detail
    return {
        story: { storyId, slug: storySlug, title, author, chapterCount, aiLabel, coverHue },
        chapter: {
            chapterNo,
            title: chapter.title,
            wordCount: chapter.wordCount,
            publishedAt: entry.detail.updatedAt,
            isFree: access === 'free',
        },
        access,
        paragraphs: access === 'locked' ? paragraphs.slice(0, market.previewParagraphs) : paragraphs,
        price: chapterPrice(market, chapter.wordCount, false),
        prev: chapterNo > 1 ? chapterNo - 1 : null,
        next: chapterNo < entry.chapters.length ? chapterNo + 1 : null,
    }
}

export function seedSlugs(): { slug: string, chapterCount: number, freeChapters: number, updatedAt: number }[] {
    return INDEX.map(entry => ({
        slug: entry.detail.slug,
        chapterCount: entry.detail.chapterCount,
        freeChapters: entry.detail.freeChapters,
        updatedAt: entry.detail.updatedAt,
    }))
}
