import type { AuthTokens } from '@truyen/shared'
import type { RequestContext } from '../context.ts'
import type { UserRow } from '../repo/users.ts'
import { ApiError, googleAuthSchema, refreshSchema } from '@truyen/shared'
import { verifyGoogleIdToken } from '../auth/google.ts'
import { ACCESS_TOKEN_TTL_SECONDS, requireJwtSecret, signAccessToken } from '../auth/jwt.ts'
import { consumeRefreshToken, issueRefreshToken, revokeRefreshToken } from '../auth/refresh.ts'
import { perAppList } from '../env.ts'
import { parseJsonBody } from '../http.ts'
import { findUser, toProfile, upsertGoogleUser } from '../repo/users.ts'

async function issueSession(ctx: RequestContext, user: UserRow): Promise<AuthTokens> {
    const secret = requireJwtSecret(ctx.env.AUTH_JWT_SECRET)
    const accessToken = await signAccessToken(
        secret,
        { userId: user.user_id, appId: ctx.appId, role: user.role },
        ctx.now,
    )
    const refreshToken = await issueRefreshToken(ctx.db, ctx.appId, user.user_id, ctx.now)
    return { accessToken, refreshToken, expiresIn: ACCESS_TOKEN_TTL_SECONDS, user: toProfile(ctx.appId, user) }
}

/** Google ID token -> (app, google, sub) user -> access JWT + rotating refresh token. */
export async function googleSignIn(ctx: RequestContext): Promise<AuthTokens> {
    const input = parseJsonBody(ctx.rawBody, googleAuthSchema)
    requireJwtSecret(ctx.env.AUTH_JWT_SECRET)
    const audiences = perAppList(ctx.env.GOOGLE_CLIENT_IDS, ctx.appId)
    if (audiences.length === 0) {
        throw new ApiError('REMOTE_PAUSED', 'Google sign-in is not configured for this app')
    }
    const identity = await verifyGoogleIdToken(input.idToken, {
        audiences,
        jwks: ctx.deps.googleJwks,
        nowMs: ctx.now,
    })
    const admins = perAppList(ctx.env.ADMIN_EMAILS, ctx.appId).map(email => email.toLowerCase())
    const role = admins.includes(identity.email) ? 'admin' : 'reader'
    const user = await upsertGoogleUser(ctx.db, ctx.appId, identity, role, ctx.now)
    if (user.deleted_at !== null) {
        throw new ApiError('FORBIDDEN', 'This account has been deleted')
    }
    return issueSession(ctx, user)
}

export async function refreshSession(ctx: RequestContext): Promise<AuthTokens> {
    const input = parseJsonBody(ctx.rawBody, refreshSchema)
    requireJwtSecret(ctx.env.AUTH_JWT_SECRET)
    const userId = await consumeRefreshToken(ctx.db, ctx.appId, input.refreshToken, ctx.now, ctx.deps.logger)
    const user = await findUser(ctx.db, ctx.appId, userId)
    if (!user) {
        throw new ApiError('AUTH_REQUIRED', 'The session has expired. Please sign in again.')
    }
    return issueSession(ctx, user)
}

export async function logout(ctx: RequestContext): Promise<unknown> {
    const input = parseJsonBody(ctx.rawBody, refreshSchema)
    await revokeRefreshToken(ctx.db, ctx.appId, input.refreshToken, ctx.now)
    return { loggedOut: true }
}
