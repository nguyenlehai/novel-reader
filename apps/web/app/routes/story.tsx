import type { ChapterMeta, StoryDetail } from '@truyen/shared'
import type { Route } from './+types/story'
import { chapterPrice, formatCoins } from '@truyen/shared'
import { Lock, ShieldAlert, Sparkles } from 'lucide-react'
import { data, Link } from 'react-router'
import { AdSlot } from '~/components/ads/ad-slot'
import { Cover } from '~/components/story/cover'
import { StoryActions } from '~/components/story/story-actions'
import { HeatMeter } from '~/components/story/story-card'
import { Badge } from '~/components/ui/badge'
import { getStory } from '~/lib/catalog.server'
import { formatNumber, t } from '~/lib/i18n'
import { genreName, market, paths } from '~/lib/market'
import { pageMeta } from '~/lib/seo'
import { publicEnv } from '~/lib/user.server'

export async function loader({ params }: Route.LoaderArgs) {
    const page = await getStory(params.slug)
    if (!page) {
        throw data(null, { status: 404 })
    }
    return { ...page, siteUrl: publicEnv().siteUrl }
}

export function meta({ data: loaderData }: Route.MetaArgs) {
    if (!loaderData) {
        return pageMeta({ title: market.brand, description: market.tagline, noindex: true })
    }
    const { story, siteUrl } = loaderData
    return pageMeta({
        title: market.id === 'vn' ? `${story.title} - ${story.author}` : `${story.title} by ${story.author}`,
        description: story.synopsis,
        path: paths.story(story.slug),
        siteUrl,
        jsonLd: {
            '@context': 'https://schema.org',
            '@type': 'Book',
            'name': story.title,
            'author': { '@type': 'Person', 'name': story.author },
            'genre': story.genres.map(genreName),
            'inLanguage': market.lang,
            'description': story.synopsis,
            'numberOfPages': story.chapterCount,
            'aggregateRating': story.ratingCount > 0
                ? { '@type': 'AggregateRating', 'ratingValue': story.rating, 'ratingCount': story.ratingCount }
                : undefined,
        },
    })
}

function StoryFacts({ story }: { story: StoryDetail }) {
    return (
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
            <Badge tone={story.status === 'completed' ? 'hero' : 'muted'}>
                {t(story.status === 'completed' ? 'story.status.completed' : 'story.status.ongoing')}
            </Badge>
            <span>{story.chapterCount} {t('common.chapter').toLowerCase()}</span>
            <span>· {formatNumber(story.wordCount)} {t('common.words')}</span>
            <span>· {formatNumber(story.views)} {t('common.views')}</span>
            <span>· ★ {story.rating.toFixed(1)} ({formatNumber(story.ratingCount)})</span>
            <HeatMeter level={story.heatLevel} />
        </div>
    )
}

function ChapterList({ story, chapters }: { story: StoryDetail, chapters: ChapterMeta[] }) {
    return (
        <ol className="grid gap-1 sm:grid-cols-2">
            {chapters.map(chapter => (
                <li key={chapter.chapterNo}>
                    <Link
                        to={paths.chapter(story.slug, chapter.chapterNo)}
                        prefetch="intent"
                        className="flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm hover:bg-surface-2"
                    >
                        <span className="truncate">
                            <span className="text-muted">{chapter.chapterNo}.</span> {chapter.title}
                        </span>
                        {chapter.isFree
                            ? <span className="shrink-0 text-xs text-hero dark:text-selected">{t('story.free')}</span>
                            : (
                                    <span className="flex shrink-0 items-center gap-1 text-xs text-lock">
                                        <Lock className="size-3" aria-hidden="true" />
                                        {formatCoins(market, chapterPrice(market, chapter.wordCount, false))}
                                    </span>
                                )}
                    </Link>
                </li>
            ))}
        </ol>
    )
}

export default function StoryPage({ loaderData }: Route.ComponentProps) {
    const { story, chapters } = loaderData
    return (
        <div className="mx-auto flex max-w-5xl flex-col gap-8 px-4 py-8">
            <section className="grid gap-6 sm:grid-cols-[200px_1fr]">
                <Cover title={story.title} author={story.author} hue={story.coverHue} slug={story.slug} size="lg" className="mx-auto w-44 sm:w-full" priority />
                <div className="flex flex-col gap-3">
                    <h1 className="font-serif text-3xl font-bold leading-tight">{story.title}</h1>
                    <p className="text-muted">{t('common.by')} <span className="font-medium text-ink">{story.author}</span></p>
                    <StoryFacts story={story} />
                    <div className="flex flex-wrap gap-2">
                        {story.genres.map(genre => (
                            <Link key={genre} to={paths.genre(genre)}><Badge tone="default">{genreName(genre)}</Badge></Link>
                        ))}
                        {story.tags.map(tag => <Badge key={tag} tone="muted">{tag}</Badge>)}
                    </div>
                    <p className="whitespace-pre-line leading-relaxed">{story.synopsis}</p>
                    <p className="flex items-start gap-2 rounded-lg bg-surface-2 p-3 text-xs text-muted">
                        <Sparkles className="mt-0.5 size-4 shrink-0 text-action" aria-hidden="true" />
                        {story.aiLabel || t('common.aiNotice')}
                    </p>
                    {story.contentWarnings.length > 0 && (
                        <p className="flex items-start gap-2 text-xs text-muted">
                            <ShieldAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                            {t('story.warnings')}: {story.contentWarnings.join(', ')}
                        </p>
                    )}
                    <StoryActions story={story} />
                    <p className="text-xs text-muted">
                        {market.id === 'vn'
                            ? `${story.freeChapters} chương đầu miễn phí${story.memberIncluded ? ' · Có trong kho hội viên' : ''}`
                            : `First ${story.freeChapters} chapters free${story.memberIncluded ? ' · Included with Plus' : ''}`}
                    </p>
                </div>
            </section>
            <AdSlot slot="story-top" />
            <section className="flex flex-col gap-3">
                <h2 className="font-serif text-xl font-bold">{t('story.chapters')}</h2>
                <ChapterList story={story} chapters={chapters} />
            </section>
        </div>
    )
}
