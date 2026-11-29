import type { ApiEnvelope, ApiErrorCode } from '@truyen/shared'
import { ApiError, isApiErrorCode } from '@truyen/shared'
import { market } from './market'

const DEFAULT_TIMEOUT_MS = 6_000

export type ApiRequest = {
    method?: 'GET' | 'POST' | 'PUT'
    body?: unknown
    token?: string
    idempotencyKey?: string
    timeoutMs?: number
}

function apiBase(): string | null {
    const value = process.env.API_BASE_URL?.trim()
    if (!value || value === 'DISABLED') {
        return null
    }
    return value.replace(/\/+$/, '')
}

export function apiEnabled(): boolean {
    return apiBase() !== null
}

function buildHeaders(request: ApiRequest): Headers {
    const headers = new Headers({ 'accept': 'application/json', 'x-app-id': market.appId })
    if (request.body !== undefined) {
        headers.set('content-type', 'application/json')
    }
    if (request.token) {
        headers.set('authorization', `Bearer ${request.token}`)
    }
    if (request.idempotencyKey) {
        headers.set('idempotency-key', request.idempotencyKey)
    }
    return headers
}

function failure(code: ApiErrorCode, message: string): ApiError {
    return new ApiError(code, message)
}

/** Calls the novel-api Worker and unwraps its `{ ok, data | error }` envelope. */
export async function apiFetch<T>(path: string, request: ApiRequest = {}): Promise<T> {
    const base = apiBase()
    if (!base) {
        throw failure('REMOTE_PAUSED', 'API is disabled')
    }
    const url = `${base}/v1/${market.appId}/${path.replace(/^\/+/, '')}`
    let response: Response
    try {
        response = await fetch(url, {
            method: request.method ?? 'GET',
            headers: buildHeaders(request),
            body: request.body === undefined ? undefined : JSON.stringify(request.body),
            signal: AbortSignal.timeout(request.timeoutMs ?? DEFAULT_TIMEOUT_MS),
        })
    }
    catch (error: unknown) {
        console.error(JSON.stringify({ event: 'api_network_error', path, message: String(error) }))
        throw failure('NETWORK', 'Network error')
    }
    let envelope: ApiEnvelope<T>
    try {
        envelope = await response.json() as ApiEnvelope<T>
    }
    catch {
        throw failure('SERVER', `Unexpected response (${response.status})`)
    }
    if (envelope.ok) {
        return envelope.data
    }
    const code = isApiErrorCode(envelope.error?.code) ? envelope.error.code : 'SERVER'
    throw new ApiError(code, envelope.error?.message ?? 'Request failed', response.status)
}

/** True for failures where the public catalog should fall back to bundled seed content. */
export function isUnavailable(error: unknown): boolean {
    return error instanceof ApiError
        && (error.code === 'REMOTE_PAUSED' || error.code === 'NETWORK' || error.code === 'SERVER'
            || error.code === 'RATE_LIMITED')
}
