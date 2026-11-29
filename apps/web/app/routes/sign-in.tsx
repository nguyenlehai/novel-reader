import type { Route } from './+types/sign-in'
import type { RootLoaderData } from '~/root'
import { useEffect, useRef } from 'react'
import { useFetcher, useRouteLoaderData, useSearchParams } from 'react-router'
import { market, safeRedirect } from '~/lib/market'
import { pageMeta } from '~/lib/seo'
import { track } from '~/lib/tracking'

type GoogleId = {
    initialize: (options: { client_id: string, callback: (response: { credential: string }) => void, ux_mode?: string }) => void
    renderButton: (element: HTMLElement, options: Record<string, unknown>) => void
}

type GoogleWindow = Window & { google?: { accounts: { id: GoogleId } } }

const COPY = market.id === 'vn'
    ? { title: 'Đăng nhập', lead: 'Đăng nhập để đồng bộ tủ truyện, nhận Linh Thạch điểm danh và mở khóa chương.', off: 'Đăng nhập đang tạm dừng trong lúc hệ thống ví/tài khoản bảo trì. Bạn vẫn đọc được các chương miễn phí.', guest: 'Không cần tài khoản để đọc chương miễn phí.' }
    : { title: 'Sign in', lead: 'Sign in to sync your library, claim daily coins and unlock chapters.', off: 'Sign-in is paused while accounts are under maintenance. Free chapters are still available.', guest: 'No account needed to read free chapters.' }

export function meta() {
    return pageMeta({ title: COPY.title, description: COPY.lead, noindex: true })
}

function useGoogleButton(clientId: string, onCredential: (credential: string) => void) {
    const container = useRef<HTMLDivElement>(null)
    useEffect(() => {
        if (!clientId || !container.current) {
            return
        }
        const script = document.createElement('script')
        script.src = 'https://accounts.google.com/gsi/client'
        script.async = true
        script.onload = () => {
            const google = (window as GoogleWindow).google
            if (!google || !container.current) {
                return
            }
            google.accounts.id.initialize({ client_id: clientId, callback: response => onCredential(response.credential) })
            google.accounts.id.renderButton(container.current, { theme: 'filled_blue', size: 'large', shape: 'pill', locale: market.lang })
        }
        document.head.appendChild(script)
        return () => script.remove()
        // onCredential identity changes each render; the button only needs wiring once.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [clientId])
    return container
}

export default function SignInPage(_: Route.ComponentProps) {
    const root = useRouteLoaderData<RootLoaderData>('root')
    const [params] = useSearchParams()
    const fetcher = useFetcher<{ ok: boolean, message?: string }>()
    const redirectTo = safeRedirect(params.get('redirectTo'))
    const clientId = root?.env.googleClientId ?? ''
    const enabled = Boolean(clientId && root?.env.apiEnabled)
    const button = useGoogleButton(enabled ? clientId : '', (credential) => {
        track('CompleteRegistration')
        fetcher.submit({ credential, redirectTo }, { method: 'post', action: '/auth/google' })
    })
    return (
        <div className="mx-auto flex max-w-md flex-col items-center gap-5 px-4 py-16 text-center">
            <h1 className="font-serif text-3xl font-bold">{COPY.title}</h1>
            <p className="text-muted">{enabled ? COPY.lead : COPY.off}</p>
            {enabled && <div ref={button} className="min-h-11" />}
            {fetcher.state !== 'idle' && <p className="text-sm text-muted">…</p>}
            {fetcher.data && !fetcher.data.ok && <p role="alert" className="text-sm text-action">{fetcher.data.message}</p>}
            <p className="text-xs text-muted">{COPY.guest}</p>
        </div>
    )
}
