import { LegalPage } from '~/components/layout/legal-page'
import { aiPolicyDoc } from '~/lib/legal-content'
import { market, paths } from '~/lib/market'
import { pageMeta } from '~/lib/seo'

export function meta() {
    return pageMeta({ title: aiPolicyDoc().title, description: market.tagline, path: paths.aiPolicy() })
}

export default function AiPolicyPage() {
    return <LegalPage doc={aiPolicyDoc()} />
}
