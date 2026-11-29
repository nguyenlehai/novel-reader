import { isFreeChapter } from '@truyen/shared'
import { getStory, listStories } from '~/lib/catalog.server'
import { market, paths } from '~/lib/market'
import { publicEnv } from '~/lib/user.server'

const MAX_URLS = 45_000

function urlEntry(loc: string, lastmod?: number): string {
    const date = lastmod ? `<lastmod>${new Date(lastmod).toISOString().slice(0, 10)}</lastmod>` : ''
    return `<url><loc>${loc}</loc>${date}</url>`
}

/** Home, genres, stories and only the free (indexable) chapters; locked chapters stay out. */
export async function loader() {
    const site = publicEnv().siteUrl.replace(/\/+$/, '')
    const listing = await listStories({ pageSize: 60, sort: 'updated' })
    const urls: string[] = [
        urlEntry(`${site}/`),
        urlEntry(`${site}${paths.rankings()}`),
        ...market.genres.map(genre => urlEntry(`${site}${paths.genre(genre.slug)}`)),
    ]
    const pages = await Promise.all(listing.items.map(story => getStory(story.slug)))
    pages.forEach((page) => {
        if (!page) {
            return
        }
        urls.push(urlEntry(`${site}${paths.story(page.story.slug)}`, page.story.updatedAt))
        page.chapters
            .filter(chapter => isFreeChapter(page.story, chapter.chapterNo))
            .forEach(chapter => urls.push(urlEntry(`${site}${paths.chapter(page.story.slug, chapter.chapterNo)}`)))
    })
    const body = `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.slice(0, MAX_URLS).join('')}</urlset>`
    return new Response(body, {
        headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' },
    })
}
