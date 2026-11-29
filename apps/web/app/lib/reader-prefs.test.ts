import { describe, expect, it } from 'vitest'
import { clampFontSize, clampLineHeight, DEFAULT_PREFS, READER_THEMES, readerStyle } from './reader-prefs'

describe('reader prefs', () => {
    it('offers ten reading backgrounds', () => {
        expect(READER_THEMES).toHaveLength(10)
        expect(new Set(READER_THEMES.map(theme => theme.id)).size).toBe(10)
    })

    it('clamps font size and line height to readable bounds', () => {
        expect(clampFontSize(8)).toBe(14)
        expect(clampFontSize(99)).toBe(30)
        expect(clampLineHeight(1)).toBe(1.4)
        expect(clampLineHeight(1.86)).toBe(1.9)
    })

    it('maps prefs to CSS variables', () => {
        const style = readerStyle({ ...DEFAULT_PREFS, themeId: 'night', fontSize: 22 }) as Record<string, unknown>
        expect(style['--reader-bg']).toBe('#15191d')
        expect(style.fontSize).toBe('22px')
    })

    it('follows the site palette by default', () => {
        const style = readerStyle(DEFAULT_PREFS) as Record<string, unknown>
        expect(style['--reader-bg']).toBe('var(--surface)')
    })

    it('falls back to the first theme for unknown ids', () => {
        const style = readerStyle({ ...DEFAULT_PREFS, themeId: 'missing' }) as Record<string, unknown>
        expect(style['--reader-bg']).toBe(READER_THEMES[0]!.bg)
    })
})
