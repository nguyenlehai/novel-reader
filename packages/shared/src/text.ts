const COMBINING_MARKS = /\p{M}/gu

/** Removes Vietnamese (and other Latin) diacritics, including đ/Đ. */
export function stripDiacritics(value: string): string {
    return value
        .normalize('NFD')
        .replace(COMBINING_MARKS, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'D')
}

export function slugify(value: string): string {
    return stripDiacritics(value)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 120)
}

/** Lowercase, diacritic-free, single-spaced text used for accent-insensitive search. */
export function normalizeSearch(value: string): string {
    return stripDiacritics(value).toLowerCase().replace(/\s+/g, ' ').trim()
}

export function countWords(value: string): number {
    const trimmed = value.trim()
    return trimmed ? trimmed.split(/\s+/).length : 0
}

/** Splits a chapter body into paragraphs separated by blank lines. */
export function splitParagraphs(body: string): string[] {
    return body
        .replace(/\r\n/g, '\n')
        .split(/\n\s*\n/)
        .map(paragraph => paragraph.replace(/\s*\n\s*/g, ' ').trim())
        .filter(Boolean)
}

export function chapterSlug(prefix: string, chapterNo: number): string {
    return `${prefix}${chapterNo}`
}

export function parseChapterSlug(prefix: string, value: string): number | null {
    if (!value.startsWith(prefix)) {
        return null
    }
    const parsed = Number(value.slice(prefix.length))
    return Number.isInteger(parsed) && parsed > 0 ? parsed : null
}
