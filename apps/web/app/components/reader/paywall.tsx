import type { ChapterPayload, MePayload } from '@truyen/shared'
import { chapterPrice, coinsToFiat, formatCoins, formatFiat } from '@truyen/shared'
import { Crown, Gem, Lock, Ticket } from 'lucide-react'
import { useState } from 'react'
import { Link, useFetcher, useLocation } from 'react-router'
import { Button } from '~/components/ui/button'
import { assetUrl, illustration } from '~/lib/assets'
import { t } from '~/lib/i18n'
import { market, paths } from '~/lib/market'
import { track } from '~/lib/tracking'
import { newIdempotencyKey } from '~/lib/utils'

type PaywallProps = {
    payload: ChapterPayload
    me: MePayload | null
    apiEnabled: boolean
}

type ActionResult = { ok: boolean, message?: string }

function PriceLine({ price }: { price: number }) {
    const fiat = formatFiat(market, coinsToFiat(market, price))
    return (
        <p className="text-sm text-muted">
            {formatCoins(market, price)} <span className="text-xs">(≈ {fiat})</span>
        </p>
    )
}

function UnlockForms({ payload, me }: { payload: ChapterPayload, me: MePayload }) {
    const fetcher = useFetcher<ActionResult>()
    const [coinKey] = useState(newIdempotencyKey)
    const [passKey] = useState(newIdempotencyKey)
    const isMember = me.membership?.status === 'active'
    const price = chapterPrice(market, payload.chapter.wordCount, isMember)
    const enough = me.wallet.total >= price
    const busy = fetcher.state !== 'idle'
    return (
        <div className="flex w-full flex-col items-center gap-3">
            <fetcher.Form method="post" className="w-full max-w-xs">
                <input type="hidden" name="intent" value="unlock" />
                <input type="hidden" name="method" value="coins" />
                <input type="hidden" name="idempotencyKey" value={coinKey} />
                <Button type="submit" size="lg" className="w-full" disabled={!enough || busy}>
                    <Gem className="size-4" />
                    {t('paywall.unlock')} · {formatCoins(market, price)}
                </Button>
            </fetcher.Form>
            <p className="text-xs text-muted">{t('paywall.balance')}: {formatCoins(market, me.wallet.total)}</p>
            {!enough && (
                <Button asChild variant="outline" onClick={() => track('InitiateCheckout', { contentId: payload.story.storyId })}>
                    <Link to={paths.wallet()}>{t('paywall.topup')}</Link>
                </Button>
            )}
            <fetcher.Form method="post">
                <input type="hidden" name="intent" value="unlock" />
                <input type="hidden" name="method" value="free_pass" />
                <input type="hidden" name="idempotencyKey" value={passKey} />
                <Button type="submit" variant="ghost" size="sm" disabled={busy}>
                    <Ticket className="size-4" />
                    {t('paywall.freePass')}
                </Button>
            </fetcher.Form>
            {fetcher.data && !fetcher.data.ok && <p role="alert" className="text-sm text-action">{fetcher.data.message}</p>}
        </div>
    )
}

/** Shown under the preview paragraphs of a locked chapter. */
export function Paywall({ payload, me, apiEnabled }: PaywallProps) {
    const location = useLocation()
    const spot = illustration('paywall')
    return (
        <section className="my-8 flex flex-col items-center gap-4 rounded-2xl border border-border bg-surface p-6 text-center shadow-sm" aria-labelledby="paywall-title">
            {spot
                ? <img src={assetUrl(spot)} alt="" width={spot.w} height={spot.h} loading="lazy" decoding="async" className="h-24 w-auto" />
                : (
                        <div className="grid size-12 place-items-center rounded-full bg-selected/40 text-lock">
                            <Lock className="size-6" aria-hidden="true" />
                        </div>
                    )}
            <h2 id="paywall-title" className="font-serif text-xl font-bold">{t('paywall.title')}</h2>
            <PriceLine price={payload.price} />
            {!apiEnabled && <p className="max-w-sm text-sm text-muted">{t('paywall.paused')}</p>}
            {apiEnabled && !me && (
                <Button asChild size="lg">
                    <Link to={paths.signIn(location.pathname)}>{t('paywall.signIn')}</Link>
                </Button>
            )}
            {apiEnabled && me && <UnlockForms payload={payload} me={me} />}
            <Link to={paths.membership()} className="flex items-center gap-2 text-sm font-medium text-hero underline-offset-4 hover:underline dark:text-selected">
                <Crown className="size-4" aria-hidden="true" />
                {t('paywall.member')}
            </Link>
        </section>
    )
}
