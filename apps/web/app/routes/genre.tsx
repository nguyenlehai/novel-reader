import type { StoryQuery } from '@truyen/shared'
import type { Route } from './+types/genre'
import { storyQuerySchema } from '@truyen/shared'
import { data, Link } from 'react-router'
import { StoryGrid } from '~/components/story/story-grid'
import { listStories } from '~/lib/catalog.server'
import { t } from '~/lib/i18n'
import { genreName, market, paths } from '~/lib/market'
import { pageMeta } from '~/lib/seo'
import { publicEnv } from '~/lib/user.server'
import { cn } from '~/lib/utils'

const SORTS: { value: NonNullable<StoryQuery['sort']>, vi: string, en: string }[] = [
    { value: 'updated', vi: 'Mới cập nhật', en: 'Updated' },
    { value: 'views', vi: 'Đọc nhiều', en: 'Popular' },
    { value: 'rating', vi: 'Đánh giá', en: 'Top rated' },
]

export async function loader({ params, request }: Route.LoaderArgs) {
    const genre = market.genres.find(item => item.slug === params.genre)
    if (!genre) {
        throw data(null, { status: 404 })
    }
    const url = new URL(request.url)
    const parsed = storyQuerySchema.safeParse(Object.fromEntries(url.searchParams))
    const query: StoryQuery = { ...(parsed.success ? parsed.data : {}), genre: genre.slug }
    const result = await listStories(query)
    return { genre, sort: query.sort ?? 'updated', result, siteUrl: publicEnv().siteUrl }
}

export function meta({ data: loaderData }: Route.MetaArgs) {
    const name = loaderData?.genre.name ?? ''
    return pageMeta({
        title: market.id === 'vn' ? `Truyện ${name} hay` : `${name} stories`,
        description: market.id === 'vn'
            ? `Đọc truyện ${name} chọn lọc, cập nhật chương mới mỗi ngày tại ${market.brand}.`
            : `Binge the best ${name} serials on ${market.brand}. New chapters daily.`,
        path: loaderData ? paths.genre(loaderData.genre.slug) : undefined,
        siteUrl: loaderData?.siteUrl,
    })
}

export default function GenrePage({ loaderData }: Route.ComponentProps) {
    const { genre, sort, result } = loaderData
    return (
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-8">
            <h1 className="font-serif text-3xl font-bold">{genreName(genre.slug)}</h1>
            <nav className="flex flex-wrap gap-2" aria-label={t('nav.genres')}>
                {market.genres.map(item => (
                    <Link
                        key={item.slug}
                        to={paths.genre(item.slug)}
                        className={cn('rounded-full border border-border px-3 py-1 text-sm', item.slug === genre.slug && 'border-action bg-action text-action-ink')}
                    >
                        {item.name}
                    </Link>
                ))}
            </nav>
            <div className="flex gap-2 text-sm">
                {SORTS.map(option => (
                    <Link
                        key={option.value}
                        to={`?sort=${option.value}`}
                        className={cn('rounded-full px-3 py-1', option.value === sort ? 'bg-hero text-hero-ink' : 'bg-surface-2')}
                    >
                        {market.id === 'vn' ? option.vi : option.en}
                    </Link>
                ))}
            </div>
            <StoryGrid result={result} />
        </div>
    )
}
