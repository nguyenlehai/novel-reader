import { redirect } from 'react-router'
import { faviconIcoUrl } from '~/lib/brand-icons'

const CACHE_SECONDS = 86_400

/** Browsers and crawlers request /favicon.ico directly; without this route it would render the 404 page. */
export function loader() {
    return redirect(faviconIcoUrl(), {
        status: 302,
        headers: { 'cache-control': `public, max-age=${CACHE_SECONDS}` },
    })
}
