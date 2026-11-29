import type { UnlockInput, UnlockResult } from '@truyen/shared'
import type { RequestContext } from '../context.ts'
import type { ChapterRef } from '../repo/unlocks.ts'
import type { ChapterTarget } from './chapter-view.ts'
import { ApiError, canUseFreePass, planSpend, unlockSchema } from '@truyen/shared'
import { requireSession } from '../auth/session.ts'
import { requireIdempotencyKey, runIdempotent } from '../guards/idempotency.ts'
import { parseJsonBody } from '../http.ts'
import { randomId, sha256Hex } from '../lib/crypto.ts'
import { HOUR_MS } from '../lib/time.ts'
import {
    claimFreePassStatement,
    freeUnlockStatement,
    hasUnlock,
    lastFreePassAt,
    unlockAfterDebitStatement,
    unlockWithFreePassStatement,
} from '../repo/unlocks.ts'
import { debitKeys, getWallet, unlockDebitStatement } from '../repo/wallet.ts'
import { requireChapterTarget } from './chapter-view.ts'
import { entitlementFor } from './entitlement.ts'

function chapterRef(ctx: RequestContext, userId: string, target: ChapterTarget): ChapterRef {
    return { appId: ctx.appId, userId, storyId: target.story.story_id, chapterNo: target.chapter.chapter_no }
}

/** Debits bonus first, then paid, atomically with the unlock row. */
async function unlockWithCoins(ctx: RequestContext, ref: ChapterRef, price: number, key: string): Promise<void> {
    if (price === 0) {
        await freeUnlockStatement(ctx.db, ref, ctx.now).run()
        return
    }
    const wallet = await getWallet(ctx.db, ctx.appId, ref.userId)
    const plan = planSpend(wallet, price)
    if (!plan) {
        throw new ApiError('INSUFFICIENT_BALANCE', `Not enough ${ctx.market.coin.name}: need ${price}, have ${wallet.total}`)
    }
    const keyBase = `unlock:${key}`
    const keys = debitKeys(keyBase)
    const usedKeys = [plan.fromBonus > 0 ? keys.bonus : null, plan.fromPaid > 0 ? keys.paid : null]
        .filter((value): value is string => value !== null)
    await ctx.db.batch([
        unlockDebitStatement(ctx.db, { ...ref, plan, keyBase, now: ctx.now }),
        unlockAfterDebitStatement(ctx.db, ref, price, usedKeys, ctx.now),
    ])
    if (!(await hasUnlock(ctx.db, ref))) {
        throw new ApiError('INSUFFICIENT_BALANCE', `Not enough ${ctx.market.coin.name} to unlock this chapter`)
    }
}

/** One free chapter per story every `freePassHours`. */
async function unlockWithFreePass(ctx: RequestContext, ref: ChapterRef): Promise<void> {
    const windowMs = ctx.market.freePassHours * HOUR_MS
    const lastUsed = await lastFreePassAt(ctx.db, ref)
    if (!canUseFreePass(lastUsed, ctx.now, ctx.market.freePassHours)) {
        const nextAt = new Date((lastUsed ?? 0) + windowMs).toISOString()
        throw new ApiError('FORBIDDEN', `The free pass for this story is available again at ${nextAt}`)
    }
    const passRef = randomId()
    await ctx.db.batch([
        claimFreePassStatement(ctx.db, ref, passRef, ctx.now - windowMs, ctx.now),
        unlockWithFreePassStatement(ctx.db, ref, passRef, ctx.now),
    ])
    if (!(await hasUnlock(ctx.db, ref))) {
        throw new ApiError('CONFLICT', 'The free pass for this story was just used')
    }
}

async function performUnlock(ctx: RequestContext, userId: string, input: UnlockInput, key: string): Promise<UnlockResult> {
    const target = await requireChapterTarget(ctx, input.slug, input.chapterNo, { includeDrafts: false })
    const entitlement = await entitlementFor(ctx, userId, target)
    if (entitlement.access === 'locked') {
        const ref = chapterRef(ctx, userId, target)
        if (input.method === 'free_pass') {
            await unlockWithFreePass(ctx, ref)
        }
        else {
            await unlockWithCoins(ctx, ref, entitlement.price, key)
        }
    }
    const access = entitlement.access === 'locked' ? 'unlocked' : entitlement.access
    return { access, wallet: await getWallet(ctx.db, ctx.appId, userId) }
}

/** POST me/unlock — requires Idempotency-Key; a replay returns the first result without charging again. */
export async function unlock(ctx: RequestContext): Promise<UnlockResult> {
    const session = requireSession(ctx)
    const input = parseJsonBody(ctx.rawBody, unlockSchema)
    const key = requireIdempotencyKey(ctx.request)
    const call = {
        db: ctx.db,
        appId: ctx.appId,
        userId: session.userId,
        key,
        scope: 'unlock',
        requestHash: await sha256Hex(JSON.stringify(input)),
        now: ctx.now,
        logger: ctx.deps.logger,
    }
    return runIdempotent(call, () => performUnlock(ctx, session.userId, input, key))
}
