import registry from '~/data/asset-registry.json'
import { market } from './market'

export type AssetRef = {
    src: string
    w: number
    h: number
    sha: string
}

const ENTRIES = registry as Readonly<Record<string, AssetRef>>

/**
 * Art produced by the Codex asset agent (see WEB_TRUYEN/ASSETS). Every lookup returns null until the
 * asset is installed and published by sync_registry.py, so callers always keep a code-drawn fallback.
 */
export function assetFor(key: string): AssetRef | null {
    return ENTRIES[key] ?? null
}

export function coverArt(slug: string): AssetRef | null {
    return assetFor(`cover:${market.id}:${slug}`)
}

export function ogImage(): AssetRef | null {
    return assetFor(`og:${market.id}:default`)
}

export function heroArt(variant: 'desktop' | 'mobile'): AssetRef | null {
    return assetFor(`hero:${market.id}:${variant}`)
}

export function illustration(name: 'paywall'): AssetRef | null {
    return assetFor(`illus:${market.id}:${name}`)
}

export function badgeArt(level: number): AssetRef | null {
    return assetFor(`badge:${market.id}:${level}`)
}

export type IconName = '192' | '512' | 'maskable' | 'apple' | 'favicon32' | 'favicon48' | 'ico'

export function iconArt(name: IconName): AssetRef | null {
    return assetFor(`icon:${market.id}:${name}`)
}

/** Wordmark lockups: `on-dark` sits on the hero-coloured header, `on-light` on paper backgrounds. */
export function logoArt(variant: 'on-dark' | 'on-light'): AssetRef | null {
    return assetFor(`logo:${market.id}:${variant}`)
}

/** `opening` illustrates chapter 1; `cliffhanger` closes the last free chapter, just before the paywall. */
export type ChapterArtSlot = 'opening' | 'cliffhanger'

export function chapterArt(slug: string, chapterNo: number, slot: ChapterArtSlot): AssetRef | null {
    return assetFor(`chapter:${market.id}:${slug}:${chapterNo}:${slot}`)
}

/** Cache-busting URL: the content hash changes whenever Codex regenerates the file. */
export function assetUrl(asset: AssetRef): string {
    return `${asset.src}?v=${asset.sha}`
}
