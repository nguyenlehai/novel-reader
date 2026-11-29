import type { Route } from './+types/landing'
import { ShieldAlert, Sparkles } from 'lucide-react'
import { useEffect } from 'react'
import { data, Link } from 'react-router'
import { ChapterArt } from '~/components/reader/chapter-art'
import { Cover } from '~/components/story/cover'
import { HeatMeter } from '~/components/story/story-card'
import { Button } from '~/components/ui/button'
import { getPublicChapter, getStory } from '~/lib/catalog.server'
import { t } from '~/lib/i18n'
import { market, paths } from '~/lib/market'
import { pageMeta } from '~/lib/seo'
import { track } from '~/lib/tracking'

/** Paid-traffic landing: hook + chapter 1 inline, one tap to keep reading. Not indexed. */
export async function loader({ params }: Route.LoaderArgs) {
    const [page, first] = await Promise.all([getStory(params.slug), getPublicChapter(params.slug, 1)])
    if (!page || !first) {
        throw data(null, { status: 404 })
    }
    return { story: page.story, first }
}

export function meta({ data: loaderData }: Route.MetaArgs) {
    return pageMeta({
        title: loaderData?.story.title ?? market.brand,
        description: loaderData?.story.synopsis ?? market.tagline,
        noindex: true,
    })
}

export default function LandingPage({ loaderData }: Route.ComponentProps) {
    const { story, first } = loaderData
    useEffect(() => {
        track('ViewContent', { contentId: story.storyId })
    }, [story.storyId])
    return (
        <div className="flex flex-col">
            <section className="bg-hero text-hero-ink">
                <div className="mx-auto flex max-w-2xl flex-col items-center gap-4 px-4 py-10 text-center">
                    <Cover title={story.title} author={story.author} hue={story.coverHue} slug={story.slug} size="lg" className="w-40" priority />
                    <h1 className="font-serif text-3xl font-bold leading-tight">{story.title}</h1>
                    <p className="text-hero-ink/85">{story.synopsis}</p>
                    <div className="flex items-center gap-3 text-sm">
                        <HeatMeter level={story.heatLevel} />
                        <span>★ {story.rating.toFixed(1)}</span>
                        <span>{story.chapterCount} {t('common.chapter').toLowerCase()}{market.id === 'us' ? 's' : ''}</span>
                    </div>
                    <p className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-hero-ink/75">
                        <span className="flex items-center gap-1"><Sparkles className="size-3" aria-hidden="true" />{story.aiLabel || t('common.aiNotice')}</span>
                        {story.contentWarnings.length > 0 && (
                            <span className="flex items-center gap-1"><ShieldAlert className="size-3" aria-hidden="true" />{story.contentWarnings.join(', ')}</span>
                        )}
                    </p>
                </div>
            </section>
            <article className="reader-text mx-auto max-w-2xl px-4 py-8 font-serif text-lg leading-relaxed">
                <h2 className="mb-6 text-center font-sans text-sm uppercase tracking-widest text-muted">
                    {t('common.chapter')} 1 · {first.chapter.title}
                </h2>
                <div className="mb-6">
                    <ChapterArt slug={story.slug} chapterNo={1} chapterTitle={first.chapter.title} slot="opening" />
                </div>
                {first.paragraphs.map((paragraph, index) => <p key={index}>{paragraph}</p>)}
            </article>
            <div className="sticky bottom-0 border-t border-border bg-surface/95 p-3 backdrop-blur">
                <div className="mx-auto max-w-2xl">
                    <Button asChild size="lg" className="w-full">
                        <Link to={paths.chapter(story.slug, 2)} onClick={() => track('Lead', { contentId: story.storyId })}>
                            {market.id === 'vn' ? 'Đọc tiếp chương 2' : 'Keep reading · Chapter 2'} →
                        </Link>
                    </Button>
                </div>
            </div>
        </div>
    )
}
