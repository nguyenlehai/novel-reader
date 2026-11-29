import { afterEach, describe, expect, it, vi } from 'vitest'
import { market } from './market'

type Registry = Record<string, { src: string, w: number, h: number, sha: string }>

const m = market.id

function entry(name: string, size: number) {
    return { src: `/assets/${m}/icons/${name}`, w: size, h: size, sha: 'abc123def456' }
}

async function loadWith(registry: Registry) {
    vi.resetModules()
    vi.doMock('~/data/asset-registry.json', () => ({ default: registry }))
    return import('./brand-icons')
}

afterEach(() => {
    vi.doUnmock('~/data/asset-registry.json')
})

describe('brand icons before Codex installs anything', () => {
    it('falls back to the code-drawn SVG favicon', async () => {
        const icons = await loadWith({})
        expect(icons.faviconLinks()).toEqual([{ rel: 'icon', type: 'image/svg+xml', href: `/favicon-${m}.svg` }])
        expect(icons.faviconIcoUrl()).toBe(`/favicon-${m}.svg`)
    })

    it('builds a per-market manifest with the SVG icon', async () => {
        const manifest = (await loadWith({})).buildManifest()
        expect(manifest.name).toBe(market.brand)
        expect(manifest.lang).toBe(market.lang)
        expect(manifest.icons).toEqual([{ src: `/favicon-${m}.svg`, sizes: 'any', type: 'image/svg+xml' }])
    })
})

describe('brand icons once installed', () => {
    const installed: Registry = {
        [`icon:${m}:favicon32`]: entry('favicon-32.png', 32),
        [`icon:${m}:favicon48`]: entry('favicon-48.png', 48),
        [`icon:${m}:apple`]: entry('apple-touch-icon.png', 180),
        [`icon:${m}:ico`]: entry('favicon.ico', 48),
        [`icon:${m}:192`]: entry('icon-192.png', 192),
        [`icon:${m}:512`]: entry('icon-512.png', 512),
        [`icon:${m}:maskable`]: entry('icon-maskable-512.png', 512),
    }

    it('drops the SVG placeholder and links the raster favicons with cache busting', async () => {
        const links = (await loadWith(installed)).faviconLinks()
        expect(links.map(link => link.href)).not.toContain(`/favicon-${m}.svg`)
        expect(links).toContainEqual({ rel: 'icon', type: 'image/png', sizes: '32x32', href: `/assets/${m}/icons/favicon-32.png?v=abc123def456` })
        expect(links).toContainEqual({ rel: 'apple-touch-icon', sizes: '180x180', href: `/assets/${m}/icons/apple-touch-icon.png?v=abc123def456` })
    })

    it('redirects /favicon.ico to the installed ICO', async () => {
        expect((await loadWith(installed)).faviconIcoUrl()).toBe(`/assets/${m}/icons/favicon.ico?v=abc123def456`)
    })

    it('lists the PWA icons, including the maskable one', async () => {
        const { icons } = (await loadWith(installed)).buildManifest()
        expect(icons.map(icon => `${icon.sizes}:${icon.purpose}`)).toEqual(['192x192:any', '512x512:any', '512x512:maskable'])
    })
})
