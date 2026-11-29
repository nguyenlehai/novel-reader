import type { Route } from './+types/membership'
import type { RootLoaderData } from '~/root'
import { formatFiat } from '@truyen/shared'
import { Check, Crown } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Form, useActionData, useRouteLoaderData } from 'react-router'
import { toast } from 'sonner'
import { Button } from '~/components/ui/button'
import { handleBillingAction } from '~/lib/billing.server'
import { formatDate, t } from '~/lib/i18n'
import { market, paths } from '~/lib/market'
import { pageMeta } from '~/lib/seo'
import { track } from '~/lib/tracking'
import { newIdempotencyKey } from '~/lib/utils'

export function meta() {
    return pageMeta({
        title: t('membership.title'),
        description: market.membershipPlans[0]?.perks.join(' · ') ?? market.tagline,
        path: paths.membership(),
    })
}

export async function action({ request }: Route.ActionArgs) {
    return handleBillingAction(request, paths.membership())
}

const COPY = market.id === 'vn'
    ? { active: 'Bạn đang là hội viên đến', choose: 'Đăng ký', per: { 30: '/tháng', 365: '/năm' }, cancel: 'Thanh toán một lần qua payOS (chuyển khoản VietQR). Gói hội viên không tự động gia hạn.' }
    : { active: 'Your Plus membership is active until', choose: 'Join Plus', per: { 30: '/month', 365: '/year' }, cancel: 'Billed securely by Lemon Squeezy. Cancel anytime from your billing portal; access lasts until the end of the paid period.' }

export default function MembershipPage(_: Route.ComponentProps) {
    const root = useRouteLoaderData<RootLoaderData>('root')
    const result = useActionData<typeof action>()
    const [key] = useState(newIdempotencyKey)
    const membership = root?.me?.membership

    useEffect(() => {
        if (result && !result.ok && result.message) {
            toast.error(result.message)
        }
    }, [result])

    return (
        <div className="mx-auto flex max-w-4xl flex-col gap-8 px-4 py-10">
            <header className="flex flex-col items-center gap-3 text-center">
                <span className="grid size-14 place-items-center rounded-full bg-selected/40 text-lock"><Crown className="size-7" aria-hidden="true" /></span>
                <h1 className="font-serif text-3xl font-bold">{t('membership.title')}</h1>
                {membership?.status === 'active' && (
                    <p className="rounded-full bg-hero px-4 py-1 text-sm text-hero-ink">{COPY.active} {formatDate(membership.currentPeriodEnd)}</p>
                )}
            </header>
            <div className="grid gap-4 sm:grid-cols-2">
                {market.membershipPlans.map((plan, index) => (
                    <Form
                        key={plan.planId}
                        method="post"
                        onSubmit={() => track('InitiateCheckout', { value: plan.price, currency: market.fiat.code, contentId: plan.planId })}
                        className={`flex flex-col gap-4 rounded-2xl border p-6 ${index === 1 ? 'border-action bg-surface shadow-md' : 'border-border bg-surface'}`}
                    >
                        <input type="hidden" name="intent" value="checkout" />
                        <input type="hidden" name="productId" value={plan.planId} />
                        <input type="hidden" name="idempotencyKey" value={`${key}-${plan.planId}`} />
                        <h2 className="font-serif text-xl font-bold">{plan.name}</h2>
                        <p className="text-3xl font-bold">
                            {formatFiat(market, plan.price)}
                            <span className="text-base font-normal text-muted">{COPY.per[plan.periodDays as 30 | 365] ?? ''}</span>
                        </p>
                        <ul className="flex flex-col gap-2 text-sm">
                            {plan.perks.map(perk => (
                                <li key={perk} className="flex items-start gap-2"><Check className="mt-0.5 size-4 shrink-0 text-action" aria-hidden="true" />{perk}</li>
                            ))}
                        </ul>
                        <Button type="submit" size="lg" className="mt-auto" disabled={!root?.env.apiEnabled}>{COPY.choose}</Button>
                    </Form>
                ))}
            </div>
            {!root?.env.apiEnabled && <p className="text-center text-sm text-muted">{t('paywall.paused')}</p>}
            <p className="text-center text-xs text-muted">{COPY.cancel}</p>
        </div>
    )
}
