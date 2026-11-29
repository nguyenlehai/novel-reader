import type { StorySummary } from '@truyen/shared'
import { Eye, Flame, Star } from 'lucide-react'
import { Link } from 'react-router'
import { Badge } from '~/components/ui/badge'
import { formatNumber, t } from '~/lib/i18n'
import { genreName, market, paths } from '~/lib/market'
import { Cover } from './cover'

type StoryProps = { story: StorySummary }

/** Cover-forward tile (Moonquill style, also used in carousels). */
export function StoryTile({ story }: StoryProps) {
    return (
        <Link to={paths.story(story.slug)} prefetch="intent" className="group flex w-36 shrink-0 flex-col gap-2 sm:w-40">
            <Cover title={story.title} author={story.author} hue={story.coverHue} slug={story.slug} className="transition-transform group-hover:-translate-y-1" />
            <div className="flex flex-col gap-0.5">
                <span className="line-clamp-2 text-sm font-semibold leading-snug group-hover:text-action">{story.title}</span>
                <span className="flex items-center gap-2 text-xs text-muted">
                    <Star className="size-3 fill-selected text-selected" aria-hidden="true" />
                    {story.rating.toFixed(1)}
                    {story.heatLevel > 0 && <HeatMeter level={story.heatLevel} />}
                </span>
            </div>
        </Link>
    )
}

/** Dense list row (Truyện Tiên style). */
export function StoryRow({ story, rank }: StoryProps & { rank?: number }) {
    return (
        <Link
            to={paths.story(story.slug)}
            prefetch="intent"
            className="group flex gap-3 rounded-lg p-2 hover:bg-surface-2"
        >
            {rank !== undefined && (
                <span className="w-6 shrink-0 pt-1 text-center font-serif text-lg font-bold text-action">{rank}</span>
            )}
            <Cover title={story.title} author={story.author} hue={story.coverHue} slug={story.slug} size="sm" className="w-14 shrink-0" />
            <div className="flex min-w-0 flex-col gap-1">
                <span className="truncate font-semibold group-hover:text-action">{story.title}</span>
                <span className="truncate text-xs text-muted">
                    {story.author} · {story.genres.map(genreName).join(', ')}
                </span>
                <span className="flex flex-wrap items-center gap-2 text-xs text-muted">
                    <Badge tone={story.status === 'completed' ? 'hero' : 'muted'}>
                        {t(story.status === 'completed' ? 'story.status.completed' : 'story.status.ongoing')}
                    </Badge>
                    <span>{story.chapterCount} {t('common.chapter').toLowerCase()}</span>
                    <span className="flex items-center gap-1">
                        <Eye className="size-3" aria-hidden="true" />
                        {formatNumber(story.views)}
                    </span>
                </span>
            </div>
        </Link>
    )
}

export function HeatMeter({ level }: { level: number }) {
    if (market.id !== 'us' || level <= 0) {
        return null
    }
    return (
        <span className="flex items-center text-action" aria-label={`Heat level ${level} of 5`}>
            {Array.from({ length: level }, (_, index) => (
                <Flame key={index} className="size-3 fill-current" aria-hidden="true" />
            ))}
        </span>
    )
}
