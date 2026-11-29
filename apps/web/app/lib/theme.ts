const STORAGE_KEY = 'tt-theme'

export type ThemeMode = 'light' | 'dark'

/** Flips light/dark on <html data-theme> and remembers the choice. Icons switch via CSS, not state. */
export function toggleTheme(): ThemeMode {
    const root = document.documentElement
    const next: ThemeMode = root.dataset.theme === 'dark' ? 'light' : 'dark'
    root.dataset.theme = next
    try {
        localStorage.setItem(STORAGE_KEY, next)
    }
    catch {
        // Storage can be unavailable (private mode); the toggle still works for this page view.
    }
    return next
}

/** Inline script that applies the stored theme before first paint (avoids a light flash). */
export const THEME_BOOT_SCRIPT = `try{var t=localStorage.getItem('${STORAGE_KEY}');if(t!=='dark'&&t!=='light'){t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}document.documentElement.dataset.theme=t}catch(e){}`
