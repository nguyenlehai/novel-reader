import type { AppId } from '@truyen/shared'
import type { Deps, FetchFn, RequestContext } from './context.ts'
import type { Env } from './env.ts'
import type { Logger } from './log.ts'
import type { RouteMatch } from './router.ts'
import { ApiError, isAppId, marketForApp } from '@truyen/shared'
import { createGoogleJwks } from './auth/google.ts'
import { assertAdmin, authenticate } from './auth/session.ts'
import { budgetScope, consumeBudget } from './guards/budget.ts'
import { assertRemoteEnabled, requireDatabase } from './guards/killswitch.ts'
import { errorResponse, preflightResponse, readBody, successResponse } from './http.ts'
import { DAY_MS, HOUR_MS } from './lib/time.ts'
import { consoleLogger, errorMessage } from './log.ts'
import { matchRoute } from './router.ts'

const API_PATH = /^\/v1\/([^/]+)\/(.+?)\/?$/

type Outcome = {
    data: unknown
    cacheable: boolean
}

function parseApiPath(pathname: string): { appId: AppId, rest: string } {
    const match = API_PATH.exec(pathname)
    const appId = match?.[1] ?? ''
    if (!match?.[2] || !isAppId(appId)) {
        throw new ApiError('NOT_FOUND', 'Route not found')
    }
    return { appId, rest: match[2] }
}

function assertTenantHeader(request: Request, appId: AppId): void {
    const header = request.headers.get('X-App-Id')
    if (header !== null && header !== appId) {
        throw new ApiError('VALIDATION', 'X-App-Id must match the app in the URL')
    }
}

async function buildContext(
    request: Request,
    env: Env,
    deps: Deps,
    match: RouteMatch,
    target: { appId: AppId, url: URL },
    waitUntil: (promise: Promise<unknown>) => void,
): Promise<RequestContext> {
    const db = requireDatabase(env)
    const now = deps.now()
    const { route } = match
    const needsSession = route.access === 'user' || route.access === 'admin'
    const session = needsSession ? await authenticate(request, env, target.appId, now) : null
    if (route.budget) {
        await consumeBudget(db, env, budgetScope(target.appId, session, request), route.writes, now)
    }
    const rawBody = await readBody(request, route.maxBodyBytes)
    return {
        request,
        url: target.url,
        env,
        deps,
        appId: target.appId,
        market: deps.marketFor(target.appId),
        db,
        params: match.params,
        now,
        session,
        rawBody,
        waitUntil,
    }
}

/** Order: tenant -> kill switch -> route -> auth -> budget -> body -> role -> handler. */
async function handle(
    request: Request,
    env: Env,
    deps: Deps,
    waitUntil: (promise: Promise<unknown>) => void,
): Promise<Outcome> {
    const url = new URL(request.url)
    const { appId, rest } = parseApiPath(url.pathname)
    assertTenantHeader(request, appId)
    assertRemoteEnabled(env, appId)
    const match = matchRoute(request.method, rest)
    const ctx = await buildContext(request, env, deps, match, { appId, url }, waitUntil)
    if (match.route.access === 'admin') {
        await assertAdmin(ctx)
    }
    const data = await match.route.handler(ctx)
    return { data, cacheable: match.route.method === 'GET' && match.route.access === 'public' }
}

function toApiError(error: unknown, logger: Logger, request: Request): ApiError {
    if (error instanceof ApiError) {
        return error
    }
    const message = errorMessage(error)
    if (message.includes('INSUFFICIENT_BALANCE')) {
        return new ApiError('INSUFFICIENT_BALANCE', 'Not enough balance for this purchase')
    }
    logger.error('unhandled_error', { method: request.method, path: new URL(request.url).pathname, message })
    return new ApiError('SERVER', 'Something went wrong. Please try again later.')
}

async function handleFetch(request: Request, env: Env, deps: Deps, execution?: ExecutionContext): Promise<Response> {
    if (request.method === 'OPTIONS') {
        return preflightResponse(request, env)
    }
    const pending: Array<Promise<unknown>> = []
    const waitUntil = (promise: Promise<unknown>): void => {
        if (execution) {
            execution.waitUntil(promise)
            return
        }
        pending.push(promise)
    }
    try {
        const outcome = await handle(request, env, deps, waitUntil)
        await Promise.allSettled(pending)
        return successResponse(request, env, outcome.data, outcome.cacheable)
    }
    catch (error) {
        await Promise.allSettled(pending)
        return errorResponse(request, env, toApiError(error, deps.logger, request))
    }
}

/** Daily maintenance: drop expired budget windows, idempotency markers and refresh tokens. */
async function cleanup(env: Env, deps: Deps): Promise<void> {
    if (!env.DB) {
        return
    }
    const now = deps.now()
    try {
        await env.DB.batch([
            env.DB.prepare('DELETE FROM budget_counters WHERE window_start < ?').bind(now - HOUR_MS),
            env.DB.prepare('DELETE FROM idempotency_keys WHERE created_at < ?').bind(now - 7 * DAY_MS),
            env.DB.prepare('DELETE FROM refresh_tokens WHERE expires_at < ?').bind(now - DAY_MS),
        ])
    }
    catch (error) {
        deps.logger.error('cleanup_failed', { message: errorMessage(error) })
    }
}

export type WorkerOptions = Partial<Deps>

export type Worker = {
    fetch: (request: Request, env: Env, execution?: ExecutionContext) => Promise<Response>
    scheduled: (controller: ScheduledController, env: Env, execution: ExecutionContext) => Promise<void>
}

export function createWorker(options: WorkerOptions = {}): Worker {
    const now = options.now ?? (() => Date.now())
    const fetchFn: FetchFn = options.fetch ?? ((input, init) => fetch(input, init))
    const deps: Deps = {
        now,
        fetch: fetchFn,
        googleJwks: options.googleJwks ?? createGoogleJwks(fetchFn, now),
        logger: options.logger ?? consoleLogger,
        marketFor: options.marketFor ?? marketForApp,
    }
    return {
        fetch: (request, env, execution) => handleFetch(request, env, deps, execution),
        scheduled: async (_controller, env, execution) => {
            execution.waitUntil(cleanup(env, deps))
        },
    }
}

export default createWorker()
