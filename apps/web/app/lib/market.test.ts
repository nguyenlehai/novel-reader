import { describe, expect, it } from 'vitest'
import { market, paths, safeRedirect } from './market'

describe('market paths', () => {
    it('builds chapter URLs with the market chapter prefix', () => {
        expect(paths.chapter('kiem-lai', 12)).toBe(`/${market.routes.story}/kiem-lai/${market.routes.chapterPrefix}12`)
    })

    it('encodes search queries', () => {
        expect(paths.search('tiên hiệp')).toBe(`/${market.routes.search}?q=ti%C3%AAn%20hi%E1%BB%87p`)
    })

    it('adds redirectTo to the sign-in path', () => {
        expect(paths.signIn('/truyen/a')).toContain('redirectTo=%2Ftruyen%2Fa')
    })
})

describe('safeRedirect', () => {
    it('keeps same-site relative paths', () => {
        expect(safeRedirect('/vi?x=1')).toBe('/vi?x=1')
    })

    it('rejects absolute and protocol-relative URLs', () => {
        expect(safeRedirect('https://evil.example')).toBe('/')
        expect(safeRedirect('//evil.example')).toBe('/')
        expect(safeRedirect(null, '/home')).toBe('/home')
    })
})
