import type { AppId } from '@truyen/shared'
import type { RequestContext, Session } from '../context.ts'
import type { Env } from '../env.ts'
import { ApiError } from '@truyen/shared'
import { findUser } from '../repo/users.ts'
import { requireJwtSecret, verifyAccessToken } from './jwt.ts'

const BEARER = /^Bearer\s+(\S+)$/i

/** Verifies the bearer token and binds it to the URL tenant; a token of another app is rejected. */
export async function authenticate(request: Request, env: Env, appId: AppId, now: number): Promise<Session> {
    const match = BEARER.exec(request.headers.get('Authorization') ?? '')
    if (!match?.[1]) {
        throw new ApiError('AUTH_REQUIRED', 'Please sign in to continue')
    }
    const secret = requireJwtSecret(env.AUTH_JWT_SECRET)
    const claims = await verifyAccessToken(secret, match[1], now)
    if (claims.app !== appId) {
        throw new ApiError('AUTH_REQUIRED', 'The access token belongs to another app')
    }
    return { userId: claims.sub, role: claims.role }
}

export function requireSession(ctx: RequestContext): Session {
    if (!ctx.session) {
        throw new ApiError('AUTH_REQUIRED', 'Please sign in to continue')
    }
    return ctx.session
}

/** Admin routes trust the database role, not only the 15-minute token claim. */
export async function assertAdmin(ctx: RequestContext): Promise<void> {
    const session = requireSession(ctx)
    const user = session.role === 'admin' ? await findUser(ctx.db, ctx.appId, session.userId) : null
    if (!user || user.role !== 'admin') {
        throw new ApiError('FORBIDDEN', 'Admin access is required')
    }
}
