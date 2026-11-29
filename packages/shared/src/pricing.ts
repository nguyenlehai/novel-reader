import type { MarketConfig } from './markets.ts'
import type { ChapterAccess, Wallet } from './types.ts'

export type AccessContext = {
    isMember: boolean
    isUnlocked: boolean
}

export type StoryAccessRules = {
    freeChapters: number
    memberIncluded: boolean
}

export type SpendPlan = {
    fromBonus: number
    fromPaid: number
}

/** Base price of one chapter, before any membership discount. */
export function baseChapterPrice(market: MarketConfig, wordCount: number): number {
    const words = Math.max(0, Math.floor(wordCount))
    if (market.id === 'vn') {
        return Math.max(2, Math.ceil(words / 1000))
    }
    const scaled = 12 + Math.floor(words / 1000) * 2
    return Math.min(25, Math.max(12, scaled))
}

export function chapterPrice(market: MarketConfig, wordCount: number, isMember: boolean): number {
    const base = baseChapterPrice(market, wordCount)
    if (!isMember) {
        return base
    }
    const discounted = Math.ceil(base * (100 - market.memberDiscountPercent) / 100)
    return Math.max(0, discounted)
}

export function isFreeChapter(rules: StoryAccessRules, chapterNo: number): boolean {
    return chapterNo >= 1 && chapterNo <= rules.freeChapters
}

export function chapterAccess(
    rules: StoryAccessRules,
    chapterNo: number,
    context: AccessContext,
): ChapterAccess {
    if (isFreeChapter(rules, chapterNo)) {
        return 'free'
    }
    if (context.isUnlocked) {
        return 'unlocked'
    }
    if (context.isMember && rules.memberIncluded) {
        return 'member'
    }
    return 'locked'
}

/** Bonus (non-purchasable) currency is spent first, then paid currency. */
export function planSpend(wallet: Wallet, price: number): SpendPlan | null {
    if (price < 0 || wallet.total < price) {
        return null
    }
    const fromBonus = Math.min(wallet.bonus, price)
    return { fromBonus, fromPaid: price - fromBonus }
}

export function makeWallet(paid: number, bonus: number): Wallet {
    const safePaid = Math.max(0, Math.floor(paid))
    const safeBonus = Math.max(0, Math.floor(bonus))
    return { paid: safePaid, bonus: safeBonus, total: safePaid + safeBonus }
}

/** Price of a whole completed story when bought at once (≈ 65% of the sum of chapter prices). */
export function bundlePrice(chapterPrices: readonly number[]): number {
    const sum = chapterPrices.reduce((total, price) => total + price, 0)
    return Math.ceil(sum * 0.65)
}

export function canUseFreePass(lastUsedAt: number | null, now: number, hours: number): boolean {
    if (lastUsedAt === null) {
        return true
    }
    return now - lastUsedAt >= hours * 60 * 60 * 1000
}
