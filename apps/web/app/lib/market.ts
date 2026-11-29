import { chapterSlug, getMarket } from '@truyen/shared'

export const market = getMarket(__MARKET__)

const routes = market.routes

export const paths = {
    home: (): string => '/',
    genre: (slug: string): string => `/${routes.genre}/${slug}`,
    rankings: (): string => `/${routes.rankings}`,
    search: (q?: string): string =>
        q ? `/${routes.search}?q=${encodeURIComponent(q)}` : `/${routes.search}`,
    story: (slug: string): string => `/${routes.story}/${slug}`,
    chapter: (slug: string, chapterNo: number): string =>
        `/${routes.story}/${slug}/${chapterSlug(routes.chapterPrefix, chapterNo)}`,
    landing: (slug: string): string => `/s/${slug}`,
    library: (): string => `/${routes.library}`,
    wallet: (): string => `/${routes.wallet}`,
    membership: (): string => `/${routes.membership}`,
    signIn: (redirectTo?: string): string =>
        redirectTo
            ? `/${routes.signIn}?redirectTo=${encodeURIComponent(redirectTo)}`
            : `/${routes.signIn}`,
    terms: (): string => `/${routes.terms}`,
    aiPolicy: (): string => `/${routes.aiPolicy}`,
    admin: (): string => '/admin',
    adminStory: (slug: string): string => `/admin/stories/${slug}`,
    adminChapter: (slug: string, chapterNo: number): string =>
        `/admin/stories/${slug}/chapters/${chapterNo}`,
}

/** Only allow same-site relative redirects to avoid open-redirect abuse. */
export function safeRedirect(value: string | null | undefined, fallback = '/'): string {
    if (!value || !value.startsWith('/') || value.startsWith('//')) {
        return fallback
    }
    return value
}

export function genreName(slug: string): string {
    return market.genres.find(genre => genre.slug === slug)?.name ?? slug
}
