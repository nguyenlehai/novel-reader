import type { Route } from './+types/chapter'
import type { RootLoaderData } from '~/root'
import { ArrowLeft, Settings2 } from 'lucide-react'
import { useState } from 'react'
import { data, Link, useRouteLoaderData } from 'react-router'
import { AdSlot } from '~/components/ads/ad-slot'
import { ChapterArt } from '~/components/reader/chapter-art'
import { ChapterComments } from '~/components/reader/chapter-comments'
import { ChapterNav } from '~/components/reader/chapter-nav'
import { Paywall } from '~/components/reader/paywall'
import { ReaderSettings } from '~/components/reader/reader-settings'
import { TtsControls } from '~/components/reader/tts-controls'
import { useReadingProgress } from '~/components/reader/use-reading-progress'
import { Button } from '~/components/ui/button'
import { ResponsiveDialog } from '~/components/ui/responsive-dialog'
import { handleChapterAction, loadChapter, parseChapterParam } from '~/lib/chapter.server'
import { t } from '~/lib/i18n'
import { market, paths } from '~/lib/market'
import { readerStyle, useHydratedPrefs } from '~/lib/reader-prefs'
import { pageMeta } from '~/lib/seo'
import { publicEnv } from '~/lib/user.server'
import { cn } from '~/lib/utils'

export async function loader({ params, request }: Route.LoaderArgs) {
    const chapterNo = parseChapterParam(params.chapterSlug)
    const result = await loadChapter(request, params.slug, chapterNo)
    return data(
        { payload: result.payload, comments: result.comments, siteUrl: publicEnv().siteUrl },
        { headers: result.headers },
    )
}

export async function action({ params, request }: Route.ActionArgs) {
    return handleChapterAction(request, params.slug, parseChapterParam(params.chapterSlug))
}

export function meta({ data: loaderData }: Route.MetaArgs) {
    if (!loaderData) {
        return pageMeta({ title: market.brand, description: market.tagline, noindex: true })
    }
    const { payload, siteUrl } = loaderData
    const label = `${t('common.chapter')} ${payload.chapter.chapterNo}`
    return pageMeta({
        title: `${payload.story.title} - ${label}: ${payload.chapter.title}`,
        description: payload.paragraphs.slice(0, 2).join(' '),
        path: paths.chapter(payload.story.slug, payload.chapter.chapterNo),
        siteUrl,
        noindex: payload.access === 'locked',
    })
}

export default function ChapterPage({ loaderData }: Route.ComponentProps) {
    const { payload, comments } = loaderData
    const root = useRouteLoaderData<RootLoaderData>('root')
    const prefs = useHydratedPrefs()
    const [showSettings, setShowSettings] = useState(false)
    const me = root?.me ?? null
    const locked = payload.access === 'locked'
    const showAd = !root?.isPaying && payload.chapter.chapterNo % market.adEveryChapters === 0
    const artProps = { slug: payload.story.slug, chapterNo: payload.chapter.chapterNo, chapterTitle: payload.chapter.title }

    useReadingProgress({ payload, coverHue: payload.story.coverHue, signedIn: Boolean(me) })

    return (
        <div className="reader-surface min-h-dvh" style={readerStyle(prefs)}>
            <div className={cn('mx-auto flex flex-col gap-6 px-4 py-6', prefs.width === 'wide' ? 'max-w-4xl' : 'max-w-2xl')}>
                <div className="flex items-center justify-between gap-2 font-sans text-sm">
                    <Link to={paths.story(payload.story.slug)} className="flex min-w-0 items-center gap-1 hover:text-action">
                        <ArrowLeft className="size-4 shrink-0" aria-hidden="true" />
                        <span className="truncate">{payload.story.title}</span>
                    </Link>
                    <Button variant="ghost" size="sm" onClick={() => setShowSettings(true)} aria-haspopup="dialog">
                        <Settings2 className="size-4" />{t('reader.settings')}
                    </Button>
                </div>
                <ResponsiveDialog
                    open={showSettings}
                    onOpenChange={setShowSettings}
                    title={t('reader.settings')}
                    closeLabel={market.id === 'vn' ? 'Đóng' : 'Close'}
                >
                    <ReaderSettings />
                </ResponsiveDialog>
                <header className="flex flex-col gap-2 text-center">
                    <p className="font-sans text-xs uppercase tracking-widest opacity-70">{t('common.chapter')} {payload.chapter.chapterNo}</p>
                    <h1 className="text-2xl font-bold leading-snug sm:text-3xl">{payload.chapter.title}</h1>
                </header>
                {!locked && <ChapterArt {...artProps} slot="opening" />}
                {!locked && (
                    <div className="flex justify-center font-sans">
                        <TtsControls paragraphs={payload.paragraphs} />
                    </div>
                )}
                <article className={cn('reader-text', locked && 'relative max-h-[24rem] overflow-hidden')}>
                    {payload.paragraphs.map((paragraph, index) => <p key={index}>{paragraph}</p>)}
                    {locked && <div className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-[var(--reader-bg)] to-transparent" />}
                </article>
                {!locked && <ChapterArt {...artProps} slot="cliffhanger" />}
                {locked && (
                    <div className="font-sans text-ink">
                        <Paywall payload={payload} me={me} apiEnabled={Boolean(root?.env.apiEnabled)} />
                    </div>
                )}
                <p className="font-sans text-xs opacity-60">{payload.story.aiLabel || t('common.aiNotice')}</p>
                <div className="font-sans"><ChapterNav payload={payload} /></div>
                {showAd && <div className="font-sans"><AdSlot slot="chapter-end" /></div>}
                <div className="font-sans">
                    <ChapterComments comments={comments} signedIn={Boolean(me)} apiEnabled={Boolean(root?.env.apiEnabled)} />
                </div>
            </div>
        </div>
    )
}
