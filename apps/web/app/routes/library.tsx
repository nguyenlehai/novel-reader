import type { LibraryItem } from '@truyen/shared'
import type { Route } from './+types/library'
import type { LocalLibraryEntry } from '~/lib/local-library'
import { useEffect, useState } from 'react'
import { data, Form, Link } from 'react-router'
import { Cover } from '~/components/story/cover'
import { Button } from '~/components/ui/button'
import { apiEnabled, apiFetch } from '~/lib/api.server'
import { t } from '~/lib/i18n'
import { listLocalLibrary } from '~/lib/local-library'
import { market, paths } from '~/lib/market'
import { pageMeta } from '~/lib/seo'
import { hasSession, withAuth } from '~/lib/session.server'

type ShelfEntry = { slug: string, title: string, author: string, coverHue: number, lastChapterNo: number }

export async function loader({ request }: Route.LoaderArgs) {
    if (!apiEnabled() || !(await hasSession(request))) {
        return data({ remote: null as ShelfEntry[] | null })
    }
    try {
        const { data: result, headers } = await withAuth(request, token => apiFetch<{ items: LibraryItem[] }>('me/library', { token }))
        const remote: ShelfEntry[] = result.items.map(item => ({
            slug: item.story.slug,
            title: item.story.title,
            author: item.story.author,
            coverHue: item.story.coverHue,
            lastChapterNo: item.lastChapterNo,
        }))
        return data({ remote }, { headers })
    }
    catch (error: unknown) {
        console.error(JSON.stringify({ event: 'library_load_failed', message: String(error) }))
        return data({ remote: null as ShelfEntry[] | null })
    }
}

export function meta() {
    return pageMeta({ title: t('nav.library'), description: market.tagline, noindex: true })
}

function toShelf(entries: LocalLibraryEntry[]): ShelfEntry[] {
    return entries.map(({ slug, title, author, coverHue, lastChapterNo }) => ({ slug, title, author, coverHue, lastChapterNo }))
}

export default function LibraryPage({ loaderData }: Route.ComponentProps) {
    const [local, setLocal] = useState<ShelfEntry[]>([])
    useEffect(() => setLocal(toShelf(listLocalLibrary())), [])
    const shelf = loaderData.remote ?? local
    return (
        <div className="mx-auto flex max-w-5xl flex-col gap-6 px-4 py-8">
            <div className="flex items-center justify-between gap-2">
                <h1 className="font-serif text-3xl font-bold">{t('nav.library')}</h1>
                {loaderData.remote && (
                    <Form method="post" action="/auth/logout">
                        <Button variant="ghost" size="sm" type="submit">{t('nav.signOut')}</Button>
                    </Form>
                )}
            </div>
            {shelf.length === 0 && <p className="text-muted">{t('common.empty')}</p>}
            <ul className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-4 lg:grid-cols-5">
                {shelf.map(entry => (
                    <li key={entry.slug} className="flex flex-col gap-2">
                        <Link to={paths.story(entry.slug)}>
                            <Cover title={entry.title} author={entry.author} hue={entry.coverHue} slug={entry.slug} />
                        </Link>
                        <Link to={paths.chapter(entry.slug, entry.lastChapterNo)} className="text-sm font-semibold hover:text-action">
                            {t('story.continue')} {entry.lastChapterNo}
                        </Link>
                    </li>
                ))}
            </ul>
        </div>
    )
}
