export type LogValue = string | number | boolean | null | undefined
export type LogFields = Readonly<Record<string, LogValue>>

/** Minimal structured logger. Never pass tokens, secrets or request bodies. */
export type Logger = {
    warn: (event: string, fields?: LogFields) => void
    error: (event: string, fields?: LogFields) => void
}

export const consoleLogger: Logger = {
    warn: (event, fields) => console.warn(JSON.stringify({ level: 'warn', event, ...fields })),
    error: (event, fields) => console.error(JSON.stringify({ level: 'error', event, ...fields })),
}

export const silentLogger: Logger = {
    warn: () => undefined,
    error: () => undefined,
}

export function errorMessage(error: unknown): string {
    const message = error instanceof Error ? error.message : String(error)
    return message.slice(0, 300)
}
