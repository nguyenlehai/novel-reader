import type { MePayload } from '@truyen/shared'
import type { Route } from './+types/root'
import type { PublicEnv } from './lib/public-env'
import {
    data,
    isRouteErrorResponse,
    Link,
    Links,
    Meta,
    Outlet,
    Scripts,
    ScrollRestoration,
    useRouteLoaderData,
} from 'react-router'
import { Toaster } from 'sonner'
import { SiteFooter } from './components/layout/site-footer'
import { SiteHeader } from './components/layout/site-header'
import { BRAND_COLORS, faviconLinks } from './lib/brand-icons'
import { market, paths } from './lib/market'
import { THEME_BOOT_SCRIPT } from './lib/theme'
import { trackingSnippets } from './lib/tracking'
import { isPaying, loadMe, publicEnv } from './lib/user.server'
import './styles/app.css'

export type RootLoaderData = {
    me: MePayload | null
    env: PublicEnv
    isPaying: boolean
}

const FONT_URL = market.id === 'vn'
    ? 'https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;500;600;700&family=Noto+Serif:ital,wght@0,400;0,700;1,400&display=swap'
    : 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Literata:ital,opsz,wght@0,7..72,400;0,7..72,700;1,7..72,400&display=swap'

export const links: Route.LinksFunction = () => [
    { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
    { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossOrigin: 'anonymous' },
    { rel: 'stylesheet', href: FONT_URL },
    ...faviconLinks(),
    { rel: 'manifest', href: '/manifest.webmanifest' },
]

export async function loader({ request }: Route.LoaderArgs) {
    const { me, headers } = await loadMe(request)
    const payload: RootLoaderData = { me, env: publicEnv(), isPaying: isPaying(me) }
    return data(payload, { headers })
}

export function Layout({ children }: { children: React.ReactNode }) {
    const root = useRouteLoaderData<RootLoaderData>('root')
    const snippets = root ? trackingSnippets(root.env) : []
    const adsense = root?.env.adsenseClient && !root.isPaying ? root.env.adsenseClient : ''
    return (
        <html lang={market.lang} data-market={market.id} suppressHydrationWarning>
            <head>
                <meta charSet="utf-8" />
                <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
                <meta name="theme-color" content={BRAND_COLORS[market.id].theme} />
                <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
                <Meta />
                <Links />
                {snippets.map(snippet => (
                    <script key={snippet.slice(0, 40)} dangerouslySetInnerHTML={{ __html: snippet }} />
                ))}
                {root?.env.ga4Id && <script async src={`https://www.googletagmanager.com/gtag/js?id=${root.env.ga4Id}`} />}
                {adsense && (
                    <script
                        async
                        crossOrigin="anonymous"
                        src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${adsense}`}
                    />
                )}
            </head>
            <body className="flex min-h-dvh flex-col">
                <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-surface focus:p-2">
                    Skip to content
                </a>
                {children}
                <Toaster position="top-center" richColors />
                <ScrollRestoration />
                <Scripts />
            </body>
        </html>
    )
}

export default function App({ loaderData }: Route.ComponentProps) {
    return (
        <>
            <SiteHeader me={loaderData.me} />
            <main id="main" className="flex-1">
                <Outlet />
            </main>
            <SiteFooter />
        </>
    )
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
    const notFound = isRouteErrorResponse(error) && error.status === 404
    const title = notFound
        ? (market.id === 'vn' ? 'Không tìm thấy trang' : 'Page not found')
        : (market.id === 'vn' ? 'Có lỗi xảy ra' : 'Something went wrong')
    const detail = notFound
        ? (market.id === 'vn' ? 'Truyện hoặc chương này không tồn tại hoặc đã bị gỡ.' : 'This story or chapter does not exist or was removed.')
        : (market.id === 'vn' ? 'Vui lòng thử lại sau ít phút.' : 'Please try again in a moment.')
    if (!notFound) {
        console.error(error)
    }
    return (
        <main className="mx-auto flex max-w-xl flex-1 flex-col items-center gap-4 px-4 py-24 text-center">
            <h1 className="font-serif text-3xl font-bold">{title}</h1>
            <p className="text-muted">{detail}</p>
            <Link to={paths.home()} className="rounded-full bg-action px-5 py-2 font-semibold text-action-ink">
                {market.brand}
            </Link>
        </main>
    )
}
