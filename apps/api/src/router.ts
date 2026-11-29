import type { Handler } from './context.ts'
import { ApiError } from '@truyen/shared'
import * as admin from './handlers/admin.ts'
import * as auth from './handlers/auth.ts'
import * as catalog from './handlers/catalog.ts'
import * as me from './handlers/me.ts'
import * as payments from './handlers/payments.ts'
import { adReward, checkin } from './handlers/rewards.ts'
import { unlock } from './handlers/unlock.ts'
import { lemonSqueezyWebhook } from './handlers/webhooks-lemonsqueezy.ts'
import { payosWebhook } from './handlers/webhooks.ts'
import { ADMIN_CHAPTER_MAX_BODY_BYTES, DEFAULT_MAX_BODY_BYTES } from './http.ts'

export type Access = 'public' | 'user' | 'admin' | 'webhook'
export type Method = 'GET' | 'POST' | 'PUT'

export type Route = {
    method: Method
    pattern: string
    access: Access
    /** Write units charged against the minute budget. */
    writes: number
    handler: Handler
    maxBodyBytes: number
    budget: boolean
}

type RouteInput = Omit<Route, 'maxBodyBytes' | 'budget'> & Partial<Pick<Route, 'maxBodyBytes' | 'budget'>>

function route(input: RouteInput): Route {
    return { maxBodyBytes: DEFAULT_MAX_BODY_BYTES, budget: true, ...input }
}

/** The complete, fixed API surface under /v1/:appId/. */
export const ROUTES: readonly Route[] = [
    route({ method: 'GET', pattern: 'health', access: 'public', writes: 0, handler: catalog.health, budget: false }),
    route({ method: 'GET', pattern: 'catalog/home', access: 'public', writes: 0, handler: catalog.home }),
    route({ method: 'GET', pattern: 'catalog/stories', access: 'public', writes: 0, handler: catalog.stories }),
    route({ method: 'GET', pattern: 'catalog/stories/:slug', access: 'public', writes: 0, handler: catalog.storyDetail }),
    route({ method: 'GET', pattern: 'catalog/stories/:slug/chapters/:no', access: 'public', writes: 0, handler: catalog.chapter }),
    route({ method: 'GET', pattern: 'catalog/stories/:slug/comments', access: 'public', writes: 0, handler: catalog.comments }),
    route({ method: 'POST', pattern: 'auth/google', access: 'public', writes: 3, handler: auth.googleSignIn }),
    route({ method: 'POST', pattern: 'auth/refresh', access: 'public', writes: 3, handler: auth.refreshSession }),
    route({ method: 'POST', pattern: 'auth/logout', access: 'public', writes: 1, handler: auth.logout }),
    route({ method: 'GET', pattern: 'me', access: 'user', writes: 0, handler: me.me }),
    route({ method: 'POST', pattern: 'me/reading', access: 'user', writes: 1, handler: me.reading }),
    route({ method: 'GET', pattern: 'me/stories/:slug/chapters/:no', access: 'user', writes: 0, handler: me.myChapter }),
    route({ method: 'POST', pattern: 'me/unlock', access: 'user', writes: 4, handler: unlock }),
    route({ method: 'POST', pattern: 'me/checkin', access: 'user', writes: 1, handler: checkin }),
    route({ method: 'POST', pattern: 'me/ad-reward', access: 'user', writes: 3, handler: adReward }),
    route({ method: 'GET', pattern: 'me/library', access: 'user', writes: 0, handler: me.library }),
    route({ method: 'PUT', pattern: 'me/library/:slug', access: 'user', writes: 1, handler: me.saveLibrary }),
    route({ method: 'POST', pattern: 'me/comments', access: 'user', writes: 1, handler: me.postComment }),
    route({ method: 'POST', pattern: 'me/checkout', access: 'user', writes: 4, handler: payments.checkout }),
    route({ method: 'GET', pattern: 'me/orders/:orderId', access: 'user', writes: 0, handler: payments.orderStatus }),
    route({ method: 'POST', pattern: 'me/sandbox/complete', access: 'user', writes: 3, handler: payments.sandboxComplete }),
    route({ method: 'POST', pattern: 'webhooks/payos', access: 'webhook', writes: 4, handler: payosWebhook }),
    route({ method: 'POST', pattern: 'webhooks/lemonsqueezy', access: 'webhook', writes: 4, handler: lemonSqueezyWebhook }),
    route({ method: 'GET', pattern: 'admin/stories', access: 'admin', writes: 0, handler: admin.listStoriesAdmin }),
    route({ method: 'POST', pattern: 'admin/stories', access: 'admin', writes: 1, handler: admin.createStory }),
    route({ method: 'GET', pattern: 'admin/stories/:slug', access: 'admin', writes: 0, handler: admin.getStoryAdmin }),
    route({ method: 'PUT', pattern: 'admin/stories/:slug', access: 'admin', writes: 1, handler: admin.updateStoryAdmin }),
    route({
        method: 'GET',
        pattern: 'admin/stories/:slug/chapters/:no',
        access: 'admin',
        writes: 0,
        handler: admin.getChapterAdmin,
    }),
    route({
        method: 'PUT',
        pattern: 'admin/stories/:slug/chapters/:no',
        access: 'admin',
        writes: 2,
        handler: admin.putChapterAdmin,
        maxBodyBytes: ADMIN_CHAPTER_MAX_BODY_BYTES,
    }),
]

export type RouteMatch = {
    route: Route
    params: Readonly<Record<string, string>>
}

function matchPattern(pattern: string, segments: readonly string[]): Record<string, string> | null {
    const parts = pattern.split('/')
    if (parts.length !== segments.length) {
        return null
    }
    const pairs = parts.map((part, index) => [part, segments[index] ?? ''] as const)
    if (!pairs.every(([part, segment]) => part.startsWith(':') ? segment !== '' : part === segment)) {
        return null
    }
    return Object.fromEntries(pairs.filter(([part]) => part.startsWith(':')).map(([part, segment]) => [part.slice(1), segment]))
}

function decodeSegment(segment: string): string {
    try {
        return decodeURIComponent(segment)
    }
    catch {
        throw new ApiError('NOT_FOUND', 'Route not found')
    }
}

/** NOT_FOUND for unknown paths, 405 for a known path with another method. */
export function matchRoute(method: string, path: string, routes: readonly Route[] = ROUTES): RouteMatch {
    const segments = path.split('/').filter(Boolean).map(decodeSegment)
    const candidates = routes.flatMap((candidate) => {
        const params = matchPattern(candidate.pattern, segments)
        return params ? [{ route: candidate, params }] : []
    })
    if (candidates.length === 0) {
        throw new ApiError('NOT_FOUND', 'Route not found')
    }
    const match = candidates.find(candidate => candidate.route.method === method)
    if (!match) {
        throw new ApiError('VALIDATION', 'Method not allowed', 405)
    }
    return match
}
