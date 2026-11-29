import type { AppId, MarketConfig } from '@truyen/shared'
import type { Env } from '../env.ts'
import type { Product } from './products.ts'
import { ApiError } from '@truyen/shared'
import { isEnabled, perAppValue } from '../env.ts'

const SAFE_BASE_URL = /^(?:https:\/\/[^\s?#]+|http:\/\/localhost(?::\d+)?)$/

export function sandboxEnabled(env: Env): boolean {
    return isEnabled(env.SANDBOX_PAYMENTS)
}

/** Web origin per app (WEB_BASE_URL="truyen-vn=https://...,novel-us=https://..."). */
export function webBaseUrl(env: Env, appId: AppId): string {
    const value = perAppValue(env.WEB_BASE_URL, appId)?.replace(/\/+$/, '') ?? ''
    if (!SAFE_BASE_URL.test(value)) {
        throw new ApiError('REMOTE_PAUSED', 'Payments are not configured yet (WEB_BASE_URL)')
    }
    return value
}

export function sandboxCheckoutUrl(base: string, market: MarketConfig, orderId: string): string {
    return `${base}/${market.routes.wallet}?sandboxOrder=${encodeURIComponent(orderId)}`
}

export function returnUrl(base: string, market: MarketConfig, product: Product, orderId: string): string {
    const route = product.kind === 'membership' ? market.routes.membership : market.routes.wallet
    return `${base}/${route}?order=${encodeURIComponent(orderId)}`
}
