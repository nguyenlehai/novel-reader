const STORAGE_KEY = 'tt-library-v1'
const MAX_ITEMS = 200

export type LocalLibraryEntry = {
    slug: string
    title: string
    coverHue: number
    author: string
    lastChapterNo: number
    followed: boolean
    updatedAt: number
}

type LocalLibrary = Record<string, LocalLibraryEntry>

function read(): LocalLibrary {
    try {
        const raw = localStorage.getItem(STORAGE_KEY)
        const parsed: unknown = raw ? JSON.parse(raw) : {}
        return parsed && typeof parsed === 'object' ? parsed as LocalLibrary : {}
    }
    catch {
        return {}
    }
}

function write(library: LocalLibrary): void {
    try {
        const trimmed = Object.values(library)
            .sort((a, b) => b.updatedAt - a.updatedAt)
            .slice(0, MAX_ITEMS)
        localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(trimmed.map(entry => [entry.slug, entry]))))
    }
    catch {
        // Storage may be full or disabled; reading still works without saved progress.
    }
}

/** Guest bookshelf + reading progress kept on the device (source of truth until sign-in). */
export function listLocalLibrary(): LocalLibraryEntry[] {
    return Object.values(read()).sort((a, b) => b.updatedAt - a.updatedAt)
}

export function getLocalEntry(slug: string): LocalLibraryEntry | null {
    return read()[slug] ?? null
}

export function saveLocalProgress(entry: Omit<LocalLibraryEntry, 'updatedAt' | 'followed'> & { followed?: boolean }): void {
    const library = read()
    const previous = library[entry.slug]
    write({
        ...library,
        [entry.slug]: {
            ...entry,
            followed: entry.followed ?? previous?.followed ?? false,
            lastChapterNo: Math.max(entry.lastChapterNo, 1),
            updatedAt: Date.now(),
        },
    })
}

export function setLocalFollowed(slug: string, followed: boolean): void {
    const library = read()
    const previous = library[slug]
    if (!previous) {
        return
    }
    write({ ...library, [slug]: { ...previous, followed, updatedAt: Date.now() } })
}
