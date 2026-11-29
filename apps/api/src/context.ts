import type { AppId, MarketConfig, UserRole } from '@truyen/shared'
import type { Env } from './env.ts'
import type { Logger } from './log.ts'

export type FetchFn = (input: string, init?: RequestInit) => Promise<Response>

/** Returns Google's signing keys; `forceRefresh` bypasses the in-memory cache. */
export type JwksProvider = (forceRefresh: boolean) => Promise<readonly JsonWebKey[]>

/** Injectable dependencies so tests never touch the network or the real clock. */
export type Deps = {
    now: () => number
    fetch: FetchFn
    googleJwks: JwksProvider
    logger: Logger
    marketFor: (appId: AppId) => MarketConfig
}

export type Session = {
    userId: string
    role: UserRole
}

export type RequestContext = {
    request: Request
    url: URL
    env: Env
    deps: Deps
    appId: AppId
    market: MarketConfig
    db: D1Database
    params: Readonly<Record<string, string>>
    now: number
    session: Session | null
    rawBody: string
    waitUntil: (promise: Promise<unknown>) => void
}

export type Handler = (ctx: RequestContext) => Promise<unknown>
