import type { z } from 'zod'
import type { Env } from './env.ts'
import { ApiError } from '@truyen/shared'
import { csvList } from './env.ts'
import { byteLength } from './lib/crypto.ts'

export const PUBLIC_CACHE_CONTROL = 'public, s-maxage=60, stale-while-revalidate=300'
export const NO_STORE = 'no-store'
export const DEFAULT_MAX_BODY_BYTES = 256 * 1024
export const ADMIN_CHAPTER_MAX_BODY_BYTES = 512 * 1024

const RETRY_AFTER_SECONDS = '60'
const ALLOWED_HEADERS = 'authorization, content-type, idempotency-key, x-app-id'
const ALLOWED_METHODS = 'GET, POST, PUT, OPTIONS'

/** CORS headers only for origins listed in ALLOWED_ORIGINS; everything else gets no grant. */
export function corsHeaders(request: Request, env: Env): Record<string, string> {
    const origin = request.headers.get('Origin')
    if (!origin || !csvList(env.ALLOWED_ORIGINS).includes(origin)) {
        return { vary: 'Origin' }
    }
    return {
        'vary': 'Origin',
        'access-control-allow-origin': origin,
        'access-control-allow-headers': ALLOWED_HEADERS,
        'access-control-allow-methods': ALLOWED_METHODS,
        'access-control-max-age': '600',
    }
}

function respond(
    request: Request,
    env: Env,
    body: unknown,
    status: number,
    extra: Record<string, string>,
): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: {
            'content-type': 'application/json; charset=utf-8',
            'x-content-type-options': 'nosniff',
            ...corsHeaders(request, env),
            ...extra,
        },
    })
}

export function successResponse(request: Request, env: Env, data: unknown, cacheable: boolean): Response {
    const cacheControl = cacheable ? PUBLIC_CACHE_CONTROL : NO_STORE
    return respond(request, env, { ok: true, data }, 200, { 'cache-control': cacheControl })
}

export function errorResponse(request: Request, env: Env, error: ApiError): Response {
    const retry: Record<string, string> = error.code === 'REMOTE_PAUSED' || error.code === 'RATE_LIMITED'
        ? { 'retry-after': RETRY_AFTER_SECONDS }
        : {}
    const body = { ok: false, error: { code: error.code, message: error.message } }
    return respond(request, env, body, error.status, { 'cache-control': NO_STORE, ...retry })
}

export function preflightResponse(request: Request, env: Env): Response {
    return new Response(null, { status: 204, headers: { ...corsHeaders(request, env), 'cache-control': NO_STORE } })
}

/** Reads the raw body once, enforcing the byte limit before and after reading. */
export async function readBody(request: Request, maxBytes: number): Promise<string> {
    if (request.method === 'GET' || request.method === 'HEAD') {
        return ''
    }
    const declared = Number(request.headers.get('Content-Length') ?? 0)
    if (Number.isFinite(declared) && declared > maxBytes) {
        throw new ApiError('VALIDATION', 'Request body is too large', 413)
    }
    const raw = await request.text()
    if (byteLength(raw) > maxBytes) {
        throw new ApiError('VALIDATION', 'Request body is too large', 413)
    }
    return raw
}

type IssueLike = { readonly path: readonly PropertyKey[], readonly message: string }

function describeIssues(issues: readonly IssueLike[]): string {
    const described = issues
        .slice(0, 3)
        .map(issue => `${issue.path.map(String).join('.') || 'body'}: ${issue.message}`)
    return described.join('; ') || 'Request is invalid'
}

export function validate<T>(value: unknown, schema: z.ZodType<T>): T {
    const result = schema.safeParse(value)
    if (!result.success) {
        throw new ApiError('VALIDATION', describeIssues(result.error.issues))
    }
    return result.data
}

export function parseJsonText(raw: string): unknown {
    if (!raw.trim()) {
        return {}
    }
    try {
        return JSON.parse(raw)
    }
    catch {
        throw new ApiError('VALIDATION', 'Request body must be valid JSON')
    }
}

export function parseJsonBody<T>(raw: string, schema: z.ZodType<T>): T {
    return validate(parseJsonText(raw), schema)
}
