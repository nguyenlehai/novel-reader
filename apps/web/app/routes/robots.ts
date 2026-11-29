import { market } from '~/lib/market'
import { publicEnv } from '~/lib/user.server'

export function loader() {
    const site = publicEnv().siteUrl.replace(/\/+$/, '')
    const r = market.routes
    const body = [
        'User-agent: *',
        'Allow: /',
        'Disallow: /admin',
        'Disallow: /auth/',
        'Disallow: /s/',
        `Disallow: /${r.wallet}`,
        `Disallow: /${r.library}`,
        `Disallow: /${r.search}`,
        `Sitemap: ${site}/sitemap.xml`,
        '',
    ].join('\n')
    return new Response(body, { headers: { 'content-type': 'text/plain; charset=utf-8' } })
}
