/** Parses a JSON array column into strings, tolerating corrupt values. */
export function parseStringArray(json: string | null): string[] {
    if (!json) {
        return []
    }
    try {
        const parsed: unknown = JSON.parse(json)
        return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : []
    }
    catch {
        return []
    }
}

export function flag(value: boolean): number {
    return value ? 1 : 0
}

/** Escapes LIKE wildcards; queries must use `ESCAPE '\'`. */
export function escapeLike(value: string): string {
    return value.replace(/[\\%_]/g, match => `\\${match}`)
}
