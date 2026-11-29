export const API_ERROR_CODES = [
    'VALIDATION',
    'AUTH_REQUIRED',
    'FORBIDDEN',
    'NOT_FOUND',
    'RATE_LIMITED',
    'REMOTE_PAUSED',
    'INSUFFICIENT_BALANCE',
    'CONFLICT',
    'SERVER',
    'NETWORK',
] as const

export type ApiErrorCode = (typeof API_ERROR_CODES)[number]

export type ApiFailure = {
    ok: false
    error: { code: ApiErrorCode, message: string }
}

export type ApiSuccess<T> = {
    ok: true
    data: T
}

export type ApiEnvelope<T> = ApiSuccess<T> | ApiFailure

const STATUS_BY_CODE: Record<ApiErrorCode, number> = {
    VALIDATION: 400,
    AUTH_REQUIRED: 401,
    FORBIDDEN: 403,
    NOT_FOUND: 404,
    CONFLICT: 409,
    INSUFFICIENT_BALANCE: 402,
    RATE_LIMITED: 429,
    REMOTE_PAUSED: 503,
    SERVER: 500,
    NETWORK: 503,
}

export class ApiError extends Error {
    readonly code: ApiErrorCode
    readonly status: number

    constructor(code: ApiErrorCode, message: string, status?: number) {
        super(message)
        this.name = 'ApiError'
        this.code = code
        this.status = status ?? STATUS_BY_CODE[code]
    }
}

export function isApiErrorCode(value: unknown): value is ApiErrorCode {
    return typeof value === 'string' && (API_ERROR_CODES as readonly string[]).includes(value)
}

export function statusForCode(code: ApiErrorCode): number {
    return STATUS_BY_CODE[code]
}

/** Codes that must never be retried automatically by a client. */
export const NON_RETRYABLE_CODES: ReadonlySet<ApiErrorCode> = new Set([
    'VALIDATION',
    'FORBIDDEN',
    'NOT_FOUND',
    'REMOTE_PAUSED',
    'INSUFFICIENT_BALANCE',
    'CONFLICT',
])
