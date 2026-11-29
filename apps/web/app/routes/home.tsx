import type { HomePayload, StorySummary } from '@truyen/shared'
import type { Route } from './+types/home'
import { Link } from 'react-router'
import { AdSlot } from '~/components/ads/ad-slot'
import { Cover } from '~/components/story/cover'
import { RowList, Section, TileRail } from '~/components/story/section'
import { HeatMeter } from '~/components/story/story-card'
import { Badge } from '~/components/ui/badge'
import { Button } from '~/components/ui/button'
import { assetUrl, heroArt } from '~/lib/assets'
import { getHome } from '~/lib/catalog.server'
import { t } from '~/lib/i18n'
import { genreName, market, paths } from '~/lib/market'
import { pageMeta } from '~/lib/seo'
import { publicEnv } from '~/lib/user.server'

export async function loader() {
    const home = await getHome()
    return { home, siteUrl: publicEnv().siteUrl }
}

export function meta({ data }: Route.MetaArgs) {
    return pageMeta({
        title: market.brand,
        description: market.tagline,
        path: '/',
        siteUrl: data?.siteUrl,
        jsonLd: { '@context': 'https://schema.org', '@type': 'WebSite', 'name': market.brand, 'url': data?.siteUrl },
    })
}

/** Codex hero art when installed (separate mobile crop); the solid hero colour is the fallback. */
function HeroBackdrop() {
    const desktop = heroArt('desktop')
    const mobile = heroArt('mobile')
    if (!desktop && !mobile) {
        return null
    }
    const fallback = desktop ?? mobile!
    return (
        <picture className="absolute inset-0 -z-10" aria-hidden="true">
            {mobile && <source media="(max-width: 809px)" srcSet={assetUrl(mobile)} width={mobile.w} height={mobile.h} />}
            {desktop && <source media="(min-width: 810px)" srcSet={assetUrl(desktop)} width={desktop.w} height={desktop.h} />}
            <img src={assetUrl(fallback)} alt="" width={fallback.w} height={fallback.h} fetchPriority="high" decoding="async" className="size-full object-cover opacity-90" />
        </picture>
    )
}

function Hero({ story }: { story: StorySummary }) {
    return (
        <section className="relative isolate overflow-hidden bg-hero text-hero-ink">
            <HeroBackdrop />
            <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-6 px-4 py-8 sm:grid-cols-[minmax(0,1fr)_auto] sm:py-12">
                <div className="flex min-w-0 flex-col gap-3">
                    <Badge tone="action" className="w-fit">{t('home.featured')}</Badge>
                    <h1 className="font-serif text-3xl font-bold leading-tight sm:text-4xl">{story.title}</h1>
                    <p className="max-w-xl text-hero-ink/85">{story.synopsis}</p>
                    <div className="flex flex-wrap items-center gap-2 text-sm text-hero-ink/80">
                        {story.genres.map(genre => <span key={genre}>#{genreName(genre)}</span>)}
                        <HeatMeter level={story.heatLevel} />
                    </div>
                    <div className="flex gap-2 pt-2">
                        <Button asChild size="lg">
                            <Link to={paths.chapter(story.slug, 1)}>{t('story.readFromStart')}</Link>
                        </Button>
                        <Button asChild size="lg" variant="ghost" className="text-hero-ink hover:bg-white/10">
                            <Link to={paths.story(story.slug)}>{t('story.chapters')}</Link>
                        </Button>
                    </div>
                </div>
                <Cover title={story.title} author={story.author} hue={story.coverHue} slug={story.slug} size="lg" className="hidden w-48 sm:block" />
            </div>
        </section>
    )
}

function GenreChips() {
    return (
        <nav aria-label={t('nav.genres')} className="flex flex-wrap gap-2">
            {market.genres.map(genre => (
                <Link key={genre.slug} to={paths.genre(genre.slug)} className="rounded-full border border-border bg-surface px-3 py-1 text-sm hover:border-action hover:text-action">
                    {genre.name}
                </Link>
            ))}
        </nav>
    )
}

function DenseLayout({ home }: { home: HomePayload }) {
    return (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="flex min-w-0 flex-col gap-8">
                <Section title={t('home.latest')} action={{ to: paths.rankings(), label: t('nav.rankings') }}>
                    <RowList stories={home.latest} />
                </Section>
                <AdSlot slot="home-mid" />
                <Section title={t('home.completed')}>
                    <TileRail stories={home.completed} />
                </Section>
            </div>
            <aside className="flex min-w-0 flex-col gap-8">
                <Section title={t('home.topViews')}>
                    <RowList stories={home.ranking.views.slice(0, 8)} ranked />
                </Section>
                <Section title={t('home.topRating')}>
                    <RowList stories={home.ranking.rating.slice(0, 5)} ranked />
                </Section>
            </aside>
        </div>
    )
}

function CoverLayout({ home }: { home: HomePayload }) {
    return (
        <div className="flex min-w-0 flex-col gap-10">
            <Section title={t('home.featured')}><TileRail stories={home.featured} /></Section>
            <Section title={t('home.latest')}><TileRail stories={home.latest} /></Section>
            <AdSlot slot="home-mid" />
            <Section title={t('home.topViews')} action={{ to: paths.rankings(), label: t('nav.rankings') }}>
                <RowList stories={home.ranking.views.slice(0, 5)} ranked />
            </Section>
            <Section title={t('home.completed')}><TileRail stories={home.completed} /></Section>
        </div>
    )
}

export default function Home({ loaderData }: Route.ComponentProps) {
    const { home } = loaderData
    const hero = home.featured[0]
    return (
        <>
            {hero && <Hero story={hero} />}
            <div className="mx-auto flex max-w-6xl min-w-0 flex-col gap-8 px-4 py-8">
                <GenreChips />
                {home.latest.length === 0 && <p className="text-muted">{t('common.empty')}</p>}
                {market.id === 'vn' ? <DenseLayout home={home} /> : <CoverLayout home={home} />}
            </div>
        </>
    )
}
