export const MINUTE_MS = 60_000
export const HOUR_MS = 3_600_000
export const DAY_MS = 86_400_000

type LocalParts = {
    year: number
    month: number
    day: number
    hour: number
    minute: number
    second: number
}

function localParts(instant: number, timeZone: string): LocalParts {
    const formatter = new Intl.DateTimeFormat('en-US', {
        timeZone,
        hourCycle: 'h23',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
    })
    const parts = formatter.formatToParts(new Date(instant))
    const read = (type: Intl.DateTimeFormatPartTypes): number =>
        Number(parts.find(part => part.type === type)?.value ?? 0)
    return {
        year: read('year'),
        month: read('month'),
        day: read('day'),
        hour: read('hour'),
        minute: read('minute'),
        second: read('second'),
    }
}

/** Milliseconds the given time zone is ahead of UTC at that instant. */
function zoneOffset(instant: number, timeZone: string): number {
    const parts = localParts(instant, timeZone)
    const asUtc = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second)
    return asUtc - Math.floor(instant / 1000) * 1000
}

/** Converts a wall-clock midnight (expressed as a UTC timestamp) into the real instant. */
function zonedMidnight(wallClockUtc: number, timeZone: string): number {
    const firstGuess = wallClockUtc - zoneOffset(wallClockUtc, timeZone)
    return wallClockUtc - zoneOffset(firstGuess, timeZone)
}

/** YYYY-MM-DD of the instant in the market time zone. */
export function localDayKey(instant: number, timeZone: string): string {
    const parts = localParts(instant, timeZone)
    const month = String(parts.month).padStart(2, '0')
    const day = String(parts.day).padStart(2, '0')
    return `${parts.year}-${month}-${day}`
}

export function startOfLocalDay(instant: number, timeZone: string): number {
    const parts = localParts(instant, timeZone)
    return zonedMidnight(Date.UTC(parts.year, parts.month - 1, parts.day), timeZone)
}

export function startOfNextLocalDay(instant: number, timeZone: string): number {
    const parts = localParts(instant, timeZone)
    return zonedMidnight(Date.UTC(parts.year, parts.month - 1, parts.day + 1), timeZone)
}
