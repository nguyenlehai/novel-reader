import { LegalPage } from '~/components/layout/legal-page'
import { termsDoc } from '~/lib/legal-content'
import { market, paths } from '~/lib/market'
import { pageMeta } from '~/lib/seo'

export function meta() {
    return pageMeta({ title: termsDoc().title, description: market.tagline, path: paths.terms() })
}

export default function TermsPage() {
    return <LegalPage doc={termsDoc()} />
}
