import type { Route } from './+types/wallet'
import type { RootLoaderData } from '~/root'
import { formatCoins, formatFiat } from '@truyen/shared'
import { CalendarCheck, Gem } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Form, Link, useActionData, useRouteLoaderData, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { Button } from '~/components/ui/button'
import { handleBillingAction } from '~/lib/billing.server'
import { t } from '~/lib/i18n'
import { market, paths } from '~/lib/market'
import { pageMeta } from '~/lib/seo'
import { track } from '~/lib/tracking'
import { newIdempotencyKey } from '~/lib/utils'

export function meta() {
    return pageMeta({ title: t('wallet.title'), description: market.tagline, noindex: true })
}

export async function action({ request }: Route.ActionArgs) {
    return handleBillingAction(request, paths.wallet())
}

const COPY = market.id === 'vn'
    ? { paid: 'Linh Thạch', bonus: 'Linh Thạch khóa (tặng)', signIn: 'Đăng nhập để dùng ví', sandbox: 'Đơn thanh toán thử (sandbox)', complete: 'Hoàn tất thanh toán thử', note: 'Linh Thạch đã nạp không hết hạn. Linh Thạch khóa được dùng trước khi mở chương.', bonusTag: 'tặng' }
    : { paid: 'Coins', bonus: 'Bonus coins', signIn: 'Sign in to use your wallet', sandbox: 'Sandbox checkout', complete: 'Complete test payment', note: 'Purchased coins never expire. Bonus coins are spent first.', bonusTag: 'bonus' }

function SandboxBanner({ orderId }: { orderId: string }) {
    return (
        <Form method="post" className="flex flex-col items-start gap-2 rounded-xl border border-dashed border-action bg-surface p-4">
            <p className="text-sm font-semibold">{COPY.sandbox}: {orderId}</p>
            <input type="hidden" name="intent" value="sandbox-complete" />
            <input type="hidden" name="orderId" value={orderId} />
            <Button type="submit" size="sm">{COPY.complete}</Button>
        </Form>
    )
}

function Packs() {
    const [key] = useState(newIdempotencyKey)
    return (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {market.topupPacks.map(pack => (
                <Form key={pack.packId} method="post" onSubmit={() => track('InitiateCheckout', { value: pack.price, currency: market.fiat.code })}>
                    <input type="hidden" name="intent" value="checkout" />
                    <input type="hidden" name="productId" value={pack.packId} />
                    <input type="hidden" name="idempotencyKey" value={`${key}-${pack.packId}`} />
                    <button type="submit" className="flex w-full flex-col items-center gap-1 rounded-xl border border-border bg-surface p-4 hover:border-action">
                        <Gem className="size-5 text-action" aria-hidden="true" />
                        <span className="text-lg font-bold">{formatCoins(market, pack.coins)}</span>
                        {pack.bonusPercent > 0 && <span className="text-xs text-action">+{pack.bonusPercent}% {COPY.bonusTag}</span>}
                        <span className="text-sm text-muted">{formatFiat(market, pack.price)}</span>
                    </button>
                </Form>
            ))}
        </div>
    )
}

export default function WalletPage(_: Route.ComponentProps) {
    const root = useRouteLoaderData<RootLoaderData>('root')
    const result = useActionData<typeof action>()
    const [params] = useSearchParams()
    const sandboxOrder = params.get('sandboxOrder')
    const me = root?.me

    useEffect(() => {
        if (result?.ok && result.granted) {
            toast.success(`+${formatCoins(market, result.granted)}`)
        }
        if (result && !result.ok && result.message) {
            toast.error(result.message)
        }
    }, [result])

    if (!me) {
        return (
            <div className="mx-auto flex max-w-md flex-col items-center gap-4 px-4 py-16 text-center">
                <h1 className="font-serif text-3xl font-bold">{t('wallet.title')}</h1>
                <p className="text-muted">{root?.env.apiEnabled ? COPY.signIn : t('paywall.paused')}</p>
                {root?.env.apiEnabled && <Button asChild><Link to={paths.signIn(paths.wallet())}>{t('nav.signIn')}</Link></Button>}
            </div>
        )
    }
    return (
        <div className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-8">
            <h1 className="font-serif text-3xl font-bold">{t('wallet.title')}</h1>
            {sandboxOrder && <SandboxBanner orderId={sandboxOrder} />}
            <section className="grid gap-3 rounded-2xl bg-hero p-5 text-hero-ink sm:grid-cols-3">
                <div><p className="text-xs opacity-80">{COPY.paid}</p><p className="text-2xl font-bold">{formatCoins(market, me.wallet.paid)}</p></div>
                <div><p className="text-xs opacity-80">{COPY.bonus}</p><p className="text-2xl font-bold">{formatCoins(market, me.wallet.bonus)}</p></div>
                <Form method="post" className="flex items-center sm:justify-end">
                    <input type="hidden" name="intent" value="checkin" />
                    <Button type="submit" variant="primary"><CalendarCheck className="size-4" />{t('wallet.checkin')}</Button>
                </Form>
            </section>
            <p className="text-xs text-muted">{COPY.note}</p>
            <h2 className="font-serif text-xl font-bold">{t('wallet.packs')}</h2>
            <Packs />
            <Link to={paths.terms()} className="text-xs text-muted underline">{market.id === 'vn' ? 'Điều khoản ví' : 'Coin terms'}</Link>
        </div>
    )
}
