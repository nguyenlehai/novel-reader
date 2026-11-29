import type { Route } from './+types/rankings'
import { Link } from 'react-router'
import { StoryGrid } from '~/components/story/story-grid'
import { listStories } from '~/lib/catalog.server'
import { t } from '~/lib/i18n'
import { market, paths } from '~/lib/market'
import { pageMeta } from '~/lib/seo'
import { publicEnv } from '~/lib/user.server'
import { cn } from '~/lib/utils'

const TABS = [
    { value: 'views', vi: 'Đọc nhiều', en: 'Most read' },
    { value: 'rating', vi: 'Đánh giá cao', en: 'Top rated' },
    { value: 'updated', vi: 'Mới cập nhật', en: 'Fresh chapters' },
] as const

type TabValue = (typeof TABS)[number]['value']

function parseTab(value: string | null): TabValue {
    return TABS.some(tab => tab.value === value) ? value as TabValue : 'views'
}

export async function loader({ request }: Route.LoaderArgs) {
    const url = new URL(request.url)
    const tab = parseTab(url.searchParams.get('tab'))
    const page = Math.max(1, Number(url.searchParams.get('page')) || 1)
    const result = await listStories({ sort: tab, page, pageSize: 30 })
    return { tab, result, siteUrl: publicEnv().siteUrl }
}

export function meta({ data }: Route.MetaArgs) {
    return pageMeta({
        title: market.id === 'vn' ? 'Bảng xếp hạng truyện' : 'Story rankings',
        description: market.id === 'vn'
            ? 'Bảng xếp hạng truyện đọc nhiều, đánh giá cao và mới cập nhật.'
            : 'The most-read, top-rated and freshest serials right now.',
        path: paths.rankings(),
        siteUrl: data?.siteUrl,
    })
}

export default function RankingsPage({ loaderData }: Route.ComponentProps) {
    const { tab, result } = loaderData
    return (
        <div className="mx-auto flex max-w-4xl flex-col gap-6 px-4 py-8">
            <h1 className="font-serif text-3xl font-bold">{t('nav.rankings')}</h1>
            <div className="flex gap-2 text-sm" role="tablist">
                {TABS.map(item => (
                    <Link
                        key={item.value}
                        role="tab"
                        aria-selected={item.value === tab}
                        to={`?tab=${item.value}`}
                        className={cn('rounded-full px-4 py-1.5', item.value === tab ? 'bg-hero text-hero-ink' : 'bg-surface-2')}
                    >
                        {market.id === 'vn' ? item.vi : item.en}
                    </Link>
                ))}
            </div>
            <StoryGrid result={result} ranked />
        </div>
    )
}
