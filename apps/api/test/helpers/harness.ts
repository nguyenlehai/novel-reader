import type { AppId, AuthTokens, MarketConfig } from '@truyen/shared'
import type { Env } from '../../src/env.ts'
import type { Worker } from '../../src/worker.ts'
import type { FakeD1 } from './d1.ts'
import type { FakeR2 } from './r2.ts'
import { silentLogger } from '../../src/log.ts'
import { createWorker } from '../../src/worker.ts'
import { createFakeD1 } from './d1.ts'
import { googlePublicKeys, signGoogleToken } from './google.ts'
import { createFakeR2 } from './r2.ts'

export const JWT_SECRET = 'test-jwt-secret-0123456789-abcdefghijklmnopqrstuvwxyz'
/** 2026-11-13 10:00 in Ho Chi Minh City. */
export const START = Date.UTC(2026, 10, 13, 3, 0, 0)
export const API = 'https://api.example.test'
export const GOOGLE_CLIENTS: Readonly<Record<AppId, string>> = {
    'truyen-vn': 'vn-client.apps.googleusercontent.com',
    'novel-us': 'us-client.apps.googleusercontent.com',
}

export type ApiFailureBody = { code: string, message: string }
export type CallResult<T> = {
    status: number
    headers: Headers
    ok: boolean
    data: T
    error: ApiFailureBody | null
}

export type CallOptions = {
    body?: unknown
    rawBody?: string
    token?: string
    headers?: Record<string, string>
    idempotencyKey?: string
}

export type OutboundCall = {
    url: string
    init: RequestInit | undefined
}

export type Responder = (url: string, init: RequestInit | undefined) => Response | Promise<Response>

export type HarnessOptions = {
    env?: Partial<Env>
    respond?: Responder
    marketFor?: (appId: AppId) => MarketConfig
}

export type Harness = {
    worker: Worker
    env: Env
    d1: FakeD1
    r2: FakeR2
    outbound: OutboundCall[]
    now: () => number
    advance: (ms: number) => void
    call: <T = Record<string, unknown>>(method: string, path: string, options?: CallOptions) => Promise<CallResult<T>>
    signIn: (appId: AppId, identity?: { sub?: string, email?: string, name?: string }) => Promise<AuthTokens>
}

function baseEnv(d1: FakeD1, r2: FakeR2): Env {
    return {
        DB: d1.binding,
        CHAPTERS: r2.binding,
        REMOTE_ENABLED: '1',
        APP_ALLOWLIST: 'truyen-vn,novel-us',
        ALLOWED_ORIGINS: 'https://truyentien.test,https://moonquill.test',
        AUTH_JWT_SECRET: JWT_SECRET,
        GOOGLE_CLIENT_IDS: `truyen-vn=${GOOGLE_CLIENTS['truyen-vn']},novel-us=${GOOGLE_CLIENTS['novel-us']}`,
        ADMIN_EMAILS: 'truyen-vn=editor@truyentien.test,novel-us=editor@moonquill.test',
        WEB_BASE_URL: 'truyen-vn=https://truyentien.test,novel-us=https://moonquill.test',
        SANDBOX_PAYMENTS: '1',
        RATE_LIMIT_MAX_REQUESTS: '1000',
        RATE_LIMIT_MAX_WRITES: '1000',
    }
}

function buildRequest(method: string, path: string, options: CallOptions): Request {
    const headers: Record<string, string> = {
        'content-type': 'application/json',
        'cf-connecting-ip': '203.0.113.7',
        ...(options.token ? { authorization: `Bearer ${options.token}` } : {}),
        ...(options.idempotencyKey ? { 'idempotency-key': options.idempotencyKey } : {}),
        ...options.headers,
    }
    const body = options.rawBody ?? (options.body === undefined ? undefined : JSON.stringify(options.body))
    return new Request(`${API}${path}`, { method, headers, body: method === 'GET' ? undefined : body })
}

export function createHarness(options: HarnessOptions = {}): Harness {
    const d1 = createFakeD1()
    const r2 = createFakeR2()
    const outbound: OutboundCall[] = []
    const clock = { now: START }
    const env: Env = { ...baseEnv(d1, r2), ...options.env }
    const worker = createWorker({
        now: () => clock.now,
        logger: silentLogger,
        googleJwks: googlePublicKeys,
        fetch: async (url, init) => {
            outbound.push({ url, init })
            return options.respond ? options.respond(url, init) : new Response('not found', { status: 404 })
        },
        ...(options.marketFor ? { marketFor: options.marketFor } : {}),
    })

    const call = async <T>(method: string, path: string, callOptions: CallOptions = {}): Promise<CallResult<T>> => {
        const response = await worker.fetch(buildRequest(method, path, callOptions), env)
        const text = await response.text()
        const json = (text ? JSON.parse(text) : {}) as { ok?: boolean, data?: T, error?: ApiFailureBody }
        return {
            status: response.status,
            headers: response.headers,
            ok: json.ok === true,
            data: json.data as T,
            error: json.error ?? null,
        }
    }

    const signIn = async (appId: AppId, identity: { sub?: string, email?: string, name?: string } = {}) => {
        const seconds = Math.floor(clock.now / 1000)
        const idToken = await signGoogleToken({
            iss: 'https://accounts.google.com',
            aud: GOOGLE_CLIENTS[appId],
            sub: identity.sub ?? 'google-sub-1',
            email: identity.email ?? 'reader@example.test',
            email_verified: true,
            name: identity.name ?? 'Reader',
            iat: seconds,
            exp: seconds + 3600,
        })
        const result = await call<AuthTokens>('POST', `/v1/${appId}/auth/google`, { body: { idToken } })
        if (result.status !== 200) {
            throw new Error(`signIn failed: ${result.status} ${JSON.stringify(result.error)}`)
        }
        return result.data
    }

    return {
        worker,
        env,
        d1,
        r2,
        outbound,
        now: () => clock.now,
        advance: (ms) => {
            clock.now += ms
        },
        call,
        signIn,
    }
}
