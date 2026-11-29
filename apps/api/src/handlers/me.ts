import type { MePayload } from '@truyen/shared'
import type { RequestContext } from '../context.ts'
import { ApiError, commentSchema, libraryUpdateSchema, readingSchema, realmFor } from '@truyen/shared'
import { requireSession } from '../auth/session.ts'
import { parseJsonBody } from '../http.ts'
import { insertComment } from '../repo/comments.ts'
import { listLibrary, saveLibraryItem } from '../repo/library.ts'
import { findMembership, toMembershipView } from '../repo/memberships.ts'
import { addReadingSeconds, findUser, toProfile } from '../repo/users.ts'
import { getWallet } from '../repo/wallet.ts'
import { buildChapterPayload, requireChapterTarget, requireStory } from './chapter-view.ts'
import { entitlementFor } from './entitlement.ts'
import { chapterNoParam, slugParam } from './params.ts'

const PUBLIC = { includeDrafts: false }

/** Drops ASCII control characters except tab and newline. */
function stripControlCharacters(value: string): string {
    return Array.from(value)
        .filter((character) => {
            const code = character.charCodeAt(0)
            return code === 9 || code === 10 || (code >= 32 && code !== 127)
        })
        .join('')
}

async function requireUser(ctx: RequestContext) {
    const session = requireSession(ctx)
    const user = await findUser(ctx.db, ctx.appId, session.userId)
    if (!user) {
        throw new ApiError('AUTH_REQUIRED', 'Account not found. Please sign in again.')
    }
    return user
}

export async function me(ctx: RequestContext): Promise<MePayload> {
    const user = await requireUser(ctx)
    const [wallet, membership] = await Promise.all([
        getWallet(ctx.db, ctx.appId, user.user_id),
        findMembership(ctx.db, ctx.appId, user.user_id),
    ])
    return {
        user: toProfile(ctx.appId, user),
        wallet,
        membership: toMembershipView(membership, ctx.now),
        realm: realmFor(ctx.market.id, user.reading_seconds),
    }
}

/** Adds reading time (<= 600 s per call, never faster than wall-clock time). */
export async function reading(ctx: RequestContext): Promise<unknown> {
    const session = requireSession(ctx)
    const input = parseJsonBody(ctx.rawBody, readingSchema)
    const total = await addReadingSeconds(ctx.db, ctx.appId, session.userId, input.seconds, ctx.now)
    if (total === null) {
        throw new ApiError('AUTH_REQUIRED', 'Account not found. Please sign in again.')
    }
    return { readingSeconds: total, realm: realmFor(ctx.market.id, total) }
}

export async function myChapter(ctx: RequestContext): Promise<unknown> {
    const session = requireSession(ctx)
    const target = await requireChapterTarget(ctx, slugParam(ctx), chapterNoParam(ctx), PUBLIC)
    const entitlement = await entitlementFor(ctx, session.userId, target)
    const price = entitlement.access === 'locked' ? entitlement.price : 0
    return buildChapterPayload(ctx, target, entitlement.access, price, PUBLIC)
}

export async function library(ctx: RequestContext): Promise<unknown> {
    const session = requireSession(ctx)
    return { items: await listLibrary(ctx.db, ctx.appId, session.userId) }
}

export async function saveLibrary(ctx: RequestContext): Promise<unknown> {
    const session = requireSession(ctx)
    const input = parseJsonBody(ctx.rawBody, libraryUpdateSchema)
    const story = await requireStory(ctx, slugParam(ctx), PUBLIC)
    const item = await saveLibraryItem(ctx.db, ctx.appId, session.userId, story.story_id, input, ctx.now)
    if (!item) {
        throw new ApiError('NOT_FOUND', 'Story not found')
    }
    return { item }
}

export async function postComment(ctx: RequestContext): Promise<unknown> {
    const user = await requireUser(ctx)
    const input = parseJsonBody(ctx.rawBody, commentSchema)
    const target = await requireChapterTarget(ctx, input.slug, input.chapterNo, PUBLIC)
    const body = stripControlCharacters(input.body).trim()
    if (!body) {
        throw new ApiError('VALIDATION', 'body: comment is empty')
    }
    const comment = await insertComment(ctx.db, {
        appId: ctx.appId,
        storyId: target.story.story_id,
        chapterNo: input.chapterNo,
        userId: user.user_id,
        displayName: user.display_name,
        body,
    }, ctx.now)
    return { comment }
}
