import type { AssetRef } from './assets'
import { assetUrl, iconArt } from './assets'
import { market } from './market'

/** Manifest and browser-chrome colours: the market hero colour and paper canvas from app.css (light mode). */
export const BRAND_COLORS = {
    vn: { theme: '#0F5D4E', background: '#F6F1E7' },
    us: { theme: '#3B1E4A', background: '#FBF6EF' },
} as const satisfies Record<typeof market.id, { theme: string, background: string }>

/** Code-drawn favicon shipped in public/, used until the Codex brand icons are installed. */
export const FALLBACK_FAVICON = `/favicon-${market.id}.svg`

export type HeadLink = {
    rel: string
    href: string
    type?: string
    sizes?: string
}

export type ManifestIcon = {
    src: string
    sizes: string
    type: string
    purpose?: 'any' | 'maskable'
}

export type WebManifest = {
    name: string
    short_name: string
    description: string
    lang: string
    start_url: string
    display: 'standalone'
    theme_color: string
    background_color: string
    icons: ManifestIcon[]
}

function sizeOf(asset: AssetRef): string {
    return `${asset.w}x${asset.h}`
}

function pngLink(asset: AssetRef | null): HeadLink[] {
    return asset ? [{ rel: 'icon', type: 'image/png', sizes: sizeOf(asset), href: assetUrl(asset) }] : []
}

/**
 * Favicon links for <head>. Once Codex installs the raster brand icons, the SVG fallback is dropped,
 * because browsers prefer an SVG icon over PNGs and would keep showing the placeholder glyph.
 */
export function faviconLinks(): HeadLink[] {
    const raster = [...pngLink(iconArt('favicon32')), ...pngLink(iconArt('favicon48'))]
    const apple = iconArt('apple')
    const appleLink: HeadLink[] = apple
        ? [{ rel: 'apple-touch-icon', sizes: sizeOf(apple), href: assetUrl(apple) }]
        : []
    const base: HeadLink[] = raster.length > 0
        ? raster
        : [{ rel: 'icon', type: 'image/svg+xml', href: FALLBACK_FAVICON }]
    return [...base, ...appleLink]
}

/** Target of /favicon.ico: the installed ICO when present, else the SVG fallback. */
export function faviconIcoUrl(): string {
    const ico = iconArt('ico')
    return ico ? assetUrl(ico) : FALLBACK_FAVICON
}

function manifestIcons(): ManifestIcon[] {
    const installed: ManifestIcon[] = [
        { asset: iconArt('192'), purpose: 'any' as const },
        { asset: iconArt('512'), purpose: 'any' as const },
        { asset: iconArt('maskable'), purpose: 'maskable' as const },
    ].flatMap(({ asset, purpose }) =>
        asset ? [{ src: assetUrl(asset), sizes: sizeOf(asset), type: 'image/png', purpose }] : [],
    )
    return installed.length > 0
        ? installed
        : [{ src: FALLBACK_FAVICON, sizes: 'any', type: 'image/svg+xml' }]
}

/** Per-market web app manifest (one codebase serves two brands, so it cannot be a static file). */
export function buildManifest(): WebManifest {
    const colors = BRAND_COLORS[market.id]
    return {
        name: market.brand,
        short_name: market.brand,
        description: market.tagline,
        lang: market.lang,
        start_url: '/',
        display: 'standalone',
        theme_color: colors.theme,
        background_color: colors.background,
        icons: manifestIcons(),
    }
}
