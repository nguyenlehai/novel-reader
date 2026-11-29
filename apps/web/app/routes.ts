import type { RouteConfig } from '@react-router/dev/routes'
import { index, prefix, route } from '@react-router/dev/routes'
import { getMarket } from '@truyen/shared'

const market = getMarket(process.env.MARKET === 'us' ? 'us' : 'vn')
const r = market.routes

export default [
    index('routes/home.tsx'),
    route(`${r.genre}/:genre`, 'routes/genre.tsx'),
    route(r.rankings, 'routes/rankings.tsx'),
    route(r.search, 'routes/search.tsx'),
    route(`${r.story}/:slug`, 'routes/story.tsx'),
    route(`${r.story}/:slug/:chapterSlug`, 'routes/chapter.tsx'),
    route('s/:slug', 'routes/landing.tsx'),
    route(r.library, 'routes/library.tsx'),
    route(r.wallet, 'routes/wallet.tsx'),
    route(r.membership, 'routes/membership.tsx'),
    route(r.signIn, 'routes/sign-in.tsx'),
    route(r.terms, 'routes/terms.tsx'),
    route(r.aiPolicy, 'routes/ai-policy.tsx'),
    route('auth/google', 'routes/auth.google.ts'),
    route('auth/logout', 'routes/auth.logout.ts'),
    route('reader/progress', 'routes/reader.progress.ts'),
    ...prefix('admin', [
        index('routes/admin/index.tsx'),
        route('stories/:slug', 'routes/admin/story.tsx'),
        route('stories/:slug/chapters/:chapterNo', 'routes/admin/chapter.tsx'),
    ]),
    route('sitemap.xml', 'routes/sitemap.ts'),
    route('robots.txt', 'routes/robots.ts'),
    route('manifest.webmanifest', 'routes/manifest.ts'),
    route('favicon.ico', 'routes/favicon.ts'),
    route('*', 'routes/not-found.tsx'),
] satisfies RouteConfig
