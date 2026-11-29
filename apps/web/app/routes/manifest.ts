import { buildManifest } from '~/lib/brand-icons'

const CACHE_SECONDS = 3600

export function loader() {
    return new Response(JSON.stringify(buildManifest()), {
        headers: {
            'content-type': 'application/manifest+json; charset=utf-8',
            'cache-control': `public, max-age=${CACHE_SECONDS}`,
        },
    })
}
