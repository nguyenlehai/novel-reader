import type { CheckinResult, Wallet } from '@truyen/shared'
import type { RequestContext } from '../context.ts'
import { adRewardSchema, ApiError } from '@truyen/shared'
import { requireSession } from '../auth/session.ts'
import { requireIdempotencyKey, runIdempotent } from '../guards/idempotency.ts'
import { parseJsonBody } from '../http.ts'
import { sha256Hex } from '../lib/crypto.ts'
import { localDayKey, startOfLocalDay, startOfNextLocalDay } from '../lib/time.ts'
import { countLedgerKindSince, creditStatement, getWallet } from '../repo/wallet.ts'

export type AdRewardResult = {
    granted: number
    remainingToday: number
    wallet: Wallet
}

/** Daily check-in: one bonus credit per local day of the market (ledger key `checkin:<day>`). */
export async function checkin(ctx: RequestContext): Promise<CheckinResult> {
    const session = requireSession(ctx)
    const day = localDayKey(ctx.now, ctx.market.timeZone)
    const reward = ctx.market.checkinReward
    const result = await creditStatement(ctx.db, {
        appId: ctx.appId,
        userId: session.userId,
        bucket: 'bonus',
        amount: reward,
        kind: 'checkin',
        ref: day,
        idempotencyKey: `checkin:${day}`,
        now: ctx.now,
    }).run()
    return {
        granted: result.meta.changes > 0 ? reward : 0,
        wallet: await getWallet(ctx.db, ctx.appId, session.userId),
        nextAt: startOfNextLocalDay(ctx.now, ctx.market.timeZone),
    }
}

async function grantAdReward(ctx: RequestContext, userId: string, placement: string, key: string): Promise<AdRewardResult> {
    const { amount, maxPerDay } = ctx.market.adReward
    const dayStart = startOfLocalDay(ctx.now, ctx.market.timeZone)
    const result = await creditStatement(ctx.db, {
        appId: ctx.appId,
        userId,
        bucket: 'bonus',
        amount,
        kind: 'ad_reward',
        ref: placement,
        idempotencyKey: `ad:${key}`,
        now: ctx.now,
    }, {
        clause: `(SELECT COUNT(*) FROM wallet_ledger
                   WHERE app_id = ? AND user_id = ? AND kind = 'ad_reward' AND created_at >= ?) < ?`,
        params: [ctx.appId, userId, dayStart, maxPerDay],
    }).run()
    const usedToday = await countLedgerKindSince(ctx.db, ctx.appId, userId, 'ad_reward', dayStart)
    return {
        granted: result.meta.changes > 0 ? amount : 0,
        remainingToday: Math.max(0, maxPerDay - usedToday),
        wallet: await getWallet(ctx.db, ctx.appId, userId),
    }
}

/** Rewarded ads stay off until the market enables them (needs ad-network server-side verification). */
export async function adReward(ctx: RequestContext): Promise<AdRewardResult> {
    const session = requireSession(ctx)
    if (!ctx.market.adReward.enabled) {
        throw new ApiError('FORBIDDEN', 'Rewarded ads are not enabled for this market')
    }
    const input = parseJsonBody(ctx.rawBody, adRewardSchema)
    const key = requireIdempotencyKey(ctx.request)
    const call = {
        db: ctx.db,
        appId: ctx.appId,
        userId: session.userId,
        key,
        scope: 'ad-reward',
        requestHash: await sha256Hex(JSON.stringify(input)),
        now: ctx.now,
        logger: ctx.deps.logger,
    }
    return runIdempotent(call, () => grantAdReward(ctx, session.userId, input.placement, key))
}
