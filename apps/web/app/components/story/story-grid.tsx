import type { Paginated, StorySummary } from '@truyen/shared'
import { Link, useLocation } from 'react-router'
import { t } from '~/lib/i18n'
import { market } from '~/lib/market'
import { RowList } from './section'
import { StoryTile } from './story-card'

type StoryGridProps = {
    result: Paginated<StorySummary>
    ranked?: boolean
}

function pageHref(pathname: string, search: string, page: number): string {
    const params = new URLSearchParams(search)
    params.set('page', String(page))
    return `${pathname}?${params.toString()}`
}

function Pagination({ result }: { result: Paginated<StorySummary> }) {
    const location = useLocation()
    const pages = Math.max(1, Math.ceil(result.total / result.pageSize))
    if (pages <= 1) {
        return null
    }
    const previous = result.page > 1 ? result.page - 1 : null
    const next = result.page < pages ? result.page + 1 : null
    return (
        <nav className="flex items-center justify-center gap-3 pt-4 text-sm" aria-label="Pagination">
            {previous && <Link className="rounded-full border border-border px-4 py-1.5" to={pageHref(location.pathname, location.search, previous)}>←</Link>}
            <span className="text-muted">{result.page} / {pages}</span>
            {next && <Link className="rounded-full border border-border px-4 py-1.5" to={pageHref(location.pathname, location.search, next)}>→</Link>}
        </nav>
    )
}

/** Market-aware listing: dense rows for Truyện Tiên, cover grid for Moonquill. */
export function StoryGrid({ result, ranked = false }: StoryGridProps) {
    if (result.items.length === 0) {
        return <p className="py-10 text-center text-muted">{t('common.empty')}</p>
    }
    const offset = (result.page - 1) * result.pageSize
    return (
        <div className="flex flex-col gap-4">
            {market.id === 'vn' || ranked
                ? (
                        <RowList stories={result.items} ranked={ranked} />
                    )
                : (
                        <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-4 lg:grid-cols-6">
                            {result.items.map(story => <StoryTile key={story.storyId} story={story} />)}
                        </div>
                    )}
            {ranked && offset > 0 && <p className="text-center text-xs text-muted">#{offset + 1}+</p>}
            <Pagination result={result} />
        </div>
    )
}
