import type { MarketConfig } from '@truyen/shared'
import type { ProductKind } from '../repo/orders.ts'
import { ApiError, findMembershipPlan, findTopupPack } from '@truyen/shared'
import { DAY_MS } from '../lib/time.ts'

export type Product = {
    kind: ProductKind
    productId: string
    name: string
    price: number
    coins: number
    periodMs: number
}

/** productId is a top-up packId or a membership planId from the market config. */
export function resolveProduct(market: MarketConfig, productId: string): Product | null {
    const pack = findTopupPack(market, productId)
    if (pack) {
        return {
            kind: 'topup',
            productId,
            name: `${pack.coins} ${market.coin.name}`,
            price: pack.price,
            coins: pack.coins,
            periodMs: 0,
        }
    }
    const plan = findMembershipPlan(market, productId)
    if (plan) {
        return { kind: 'membership', productId, name: plan.name, price: plan.price, coins: 0, periodMs: plan.periodDays * DAY_MS }
    }
    return null
}

export function requireProduct(market: MarketConfig, productId: string): Product {
    const product = resolveProduct(market, productId)
    if (!product) {
        throw new ApiError('VALIDATION', 'productId: unknown product for this market')
    }
    return product
}

export function amountInMinorUnits(market: MarketConfig, price: number): number {
    return Math.round(price * 10 ** market.fiat.minorUnits)
}

export function amountFromMinorUnits(market: MarketConfig, amount: number): number {
    return amount / 10 ** market.fiat.minorUnits
}

/** Numeric order id (payOS requires an integer orderCode), unique per millisecond with 3 random digits. */
export function newOrderCode(now: number): string {
    const random = (crypto.getRandomValues(new Uint16Array(1))[0] ?? 0) % 1000
    return String(now * 1000 + random)
}
