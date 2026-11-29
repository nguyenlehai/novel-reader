import type { Route } from './+types/search'
import { Form } from 'react-router'
import { StoryGrid } from '~/components/story/story-grid'
import { Button } from '~/components/ui/button'
import { listStories } from '~/lib/catalog.server'
import { t } from '~/lib/i18n'
import { market } from '~/lib/market'
import { pageMeta } from '~/lib/seo'

export async function loader({ request }: Route.LoaderArgs) {
    const url = new URL(request.url)
    const q = (url.searchParams.get('q') ?? '').trim().slice(0, 100)
    const page = Math.max(1, Number(url.searchParams.get('page')) || 1)
    const result = await listStories({ q: q || undefined, page, pageSize: 24 })
    return { q, result }
}

export function meta({ data }: Route.MetaArgs) {
    const q = data?.q
    return pageMeta({
        title: q ? `"${q}"` : (market.id === 'vn' ? 'Tìm truyện' : 'Search'),
        description: market.tagline,
        noindex: true,
    })
}

export default function SearchPage({ loaderData }: Route.ComponentProps) {
    const { q, result } = loaderData
    return (
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-8">
            <Form method="get" role="search" className="flex gap-2">
                <label className="flex-1">
                    <span className="sr-only">{t('nav.searchPlaceholder')}</span>
                    <input
                        name="q"
                        defaultValue={q}
                        autoFocus
                        placeholder={t('nav.searchPlaceholder')}
                        className="h-11 w-full rounded-full border border-border bg-surface px-4"
                    />
                </label>
                <Button type="submit" size="lg">{market.id === 'vn' ? 'Tìm' : 'Search'}</Button>
            </Form>
            <p className="text-sm text-muted">
                {market.id === 'vn' ? `${result.total} kết quả` : `${result.total} results`}
            </p>
            <StoryGrid result={result} />
        </div>
    )
}
