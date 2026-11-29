import type { MetaDescriptor } from 'react-router'
import { assetUrl, ogImage } from './assets'
import { market } from './market'

type PageMeta = {
    title: string
    description: string
    path?: string
    siteUrl?: string
    noindex?: boolean
    jsonLd?: Record<string, unknown>
}

export function pageMeta({ title, description, path, siteUrl, noindex, jsonLd }: PageMeta): MetaDescriptor[] {
    const fullTitle = title === market.brand ? title : `${title} | ${market.brand}`
    const tags: MetaDescriptor[] = [
        { title: fullTitle },
        { name: 'description', content: description.slice(0, 300) },
        { property: 'og:title', content: fullTitle },
        { property: 'og:description', content: description.slice(0, 300) },
        { property: 'og:type', content: 'website' },
        { property: 'og:site_name', content: market.brand },
        { property: 'og:locale', content: market.locale.replace('-', '_') },
        { name: 'twitter:card', content: ogImage() ? 'summary_large_image' : 'summary' },
    ]
    const og = ogImage()
    if (siteUrl && og) {
        tags.push(
            { property: 'og:image', content: `${siteUrl.replace(/\/+$/, '')}${assetUrl(og)}` },
            { property: 'og:image:width', content: String(og.w) },
            { property: 'og:image:height', content: String(og.h) },
        )
    }
    if (siteUrl && path) {
        const url = `${siteUrl.replace(/\/+$/, '')}${path}`
        tags.push({ tagName: 'link', rel: 'canonical', href: url }, { property: 'og:url', content: url })
    }
    if (noindex) {
        tags.push({ name: 'robots', content: 'noindex, follow' })
    }
    if (jsonLd) {
        tags.push({ 'script:ld+json': jsonLd })
    }
    return tags
}
