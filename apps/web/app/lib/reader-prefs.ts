import type { CSSProperties } from 'react'
import { useEffect, useState } from 'react'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'

export type ReaderTheme = { id: string, label: string, bg: string, ink: string }

/** Ten reading backgrounds (VN readers expect many paper tones). */
export const READER_THEMES: readonly ReaderTheme[] = [
    { id: 'paper', label: 'Giấy ngà · Paper', bg: '#fbf4e4', ink: '#2b2418' },
    { id: 'white', label: 'Trắng · White', bg: '#ffffff', ink: '#1d1d1f' },
    { id: 'sepia', label: 'Sepia', bg: '#f1e2c6', ink: '#3a2c17' },
    { id: 'jade', label: 'Ngọc · Jade', bg: '#e3efe8', ink: '#16332a' },
    { id: 'sky', label: 'Trời · Sky', bg: '#e5eef7', ink: '#18283a' },
    { id: 'rose', label: 'Hồng · Rose', bg: '#f7e8ea', ink: '#3b1e25' },
    { id: 'lavender', label: 'Oải hương · Lavender', bg: '#eee8f6', ink: '#2a1e3b' },
    { id: 'slate', label: 'Đá · Slate', bg: '#2c333a', ink: '#dfe4e8' },
    { id: 'night', label: 'Đêm · Night', bg: '#15191d', ink: '#c9cdd1' },
    { id: 'ink', label: 'Mực · Ink', bg: '#0d0f12', ink: '#a9b0b6' },
]

export type ReaderPrefs = {
    themeId: string
    fontFamily: 'serif' | 'sans'
    fontSize: number
    lineHeight: number
    width: 'narrow' | 'wide'
}

type ReaderPrefsState = ReaderPrefs & {
    update: (patch: Partial<ReaderPrefs>) => void
}

/** Follows the site light/dark palette until the reader picks a fixed background. */
export const AUTO_THEME_ID = 'auto'

export const DEFAULT_PREFS: ReaderPrefs = {
    themeId: AUTO_THEME_ID,
    fontFamily: 'serif',
    fontSize: 20,
    lineHeight: 1.8,
    width: 'narrow',
}

export const useReaderPrefs = create<ReaderPrefsState>()(
    persist(
        set => ({
            ...DEFAULT_PREFS,
            update: patch => set(state => ({ ...state, ...patch })),
        }),
        { name: 'tt-reader-prefs', storage: createJSONStorage(() => localStorage) },
    ),
)

export function clampFontSize(value: number): number {
    return Math.min(30, Math.max(14, Math.round(value)))
}

export function clampLineHeight(value: number): number {
    return Math.min(2.4, Math.max(1.4, Math.round(value * 10) / 10))
}

/** Returns persisted prefs only after hydration so server and first client render match. */
export function useHydratedPrefs(): ReaderPrefs {
    const prefs = useReaderPrefs()
    const [hydrated, setHydrated] = useState(false)
    useEffect(() => setHydrated(true), [])
    return hydrated ? prefs : DEFAULT_PREFS
}

export function readerStyle(prefs: ReaderPrefs): CSSProperties {
    const theme = prefs.themeId === AUTO_THEME_ID
        ? { bg: 'var(--surface)', ink: 'var(--ink)' }
        : READER_THEMES.find(item => item.id === prefs.themeId) ?? READER_THEMES[0]!
    return {
        '--reader-bg': theme.bg,
        '--reader-ink': theme.ink,
        'fontFamily': prefs.fontFamily === 'serif' ? 'var(--font-read)' : 'var(--font-ui)',
        'fontSize': `${prefs.fontSize}px`,
        'lineHeight': prefs.lineHeight,
    } as CSSProperties
}
