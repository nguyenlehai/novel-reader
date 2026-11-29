import type { FetchFn } from '../context.ts'
import type { Env } from '../env.ts'
import { z } from 'zod'
import { isEnabled, keyValueMap } from '../env.ts'
import { hmacSha256Hex, timingSafeEqual } from '../lib/crypto.ts'

export const LEMONSQUEEZY_API_BASE = 'https://api.lemonsqueezy.com/v1'
const REQUEST_TIMEOUT_MS = 8000
const JSON_API = 'application/vnd.api+json'

export type LemonSqueezyConfig = {
    apiKey: string
    storeId: string
    variants: ReadonlyMap<string, string>
    testMode: boolean
}

export type CheckoutCustom = {
    app_id: string
    user_id: string
    product_id: string
    order_id: string
}

const customSchema = z.object({
    app_id: z.string(),
    user_id: z.string(),
    product_id: z.string(),
    order_id: z.string().optional(),
})

export const lemonEventSchema = z.object({
    meta: z.object({
        event_name: z.string(),
        custom_data: customSchema.nullish(),
    }),
    data: z.object({
        id: z.union([z.string(), z.number()]).transform(String),
        attributes: z.record(z.string(), z.unknown()),
    }),
})

export type LemonEvent = z.infer<typeof lemonEventSchema>

const checkoutResponseSchema = z.object({
    data: z.object({ attributes: z.object({ url: z.string().url() }) }),
})

export function lemonSqueezyConfig(env: Env): LemonSqueezyConfig | null {
    const { LEMONSQUEEZY_API_KEY: apiKey, LEMONSQUEEZY_STORE_ID: storeId } = env
    if (!apiKey || !storeId) {
        return null
    }
    return {
        apiKey,
        storeId,
        variants: keyValueMap(env.LEMONSQUEEZY_VARIANTS),
        testMode: isEnabled(env.LEMONSQUEEZY_TEST_MODE),
    }
}

/** X-Signature is the hex HMAC-SHA256 of the raw request body. */
export async function verifyLemonSignature(rawBody: string, signature: string, secret: string): Promise<boolean> {
    const expected = await hmacSha256Hex(secret, rawBody)
    return timingSafeEqual(expected, signature.trim().toLowerCase())
}

/** POST /v1/checkouts with our order metadata in checkout_data.custom. */
export async function createLemonCheckout(
    fetchFn: FetchFn,
    config: LemonSqueezyConfig,
    input: { variantId: string, email: string, custom: CheckoutCustom, redirectUrl: string, expiresAt: string },
): Promise<{ checkoutUrl: string }> {
    const attributes = {
        checkout_data: { email: input.email || undefined, custom: input.custom },
        product_options: { redirect_url: input.redirectUrl },
        expires_at: input.expiresAt,
        ...(config.testMode ? { test_mode: true } : {}),
    }
    const body = {
        data: {
            type: 'checkouts',
            attributes,
            relationships: {
                store: { data: { type: 'stores', id: config.storeId } },
                variant: { data: { type: 'variants', id: input.variantId } },
            },
        },
    }
    const response = await fetchFn(`${LEMONSQUEEZY_API_BASE}/checkouts`, {
        method: 'POST',
        headers: { 'accept': JSON_API, 'content-type': JSON_API, 'authorization': `Bearer ${config.apiKey}` },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
    const parsed = checkoutResponseSchema.safeParse(await response.json())
    if (!response.ok || !parsed.success) {
        throw new Error(`Lemon Squeezy checkout failed (${response.status})`)
    }
    return { checkoutUrl: parsed.data.data.attributes.url }
}

export function readIsoTime(value: unknown): number | null {
    if (typeof value !== 'string') {
        return null
    }
    const parsed = Date.parse(value)
    return Number.isFinite(parsed) ? parsed : null
}

/** Maps a Lemon Squeezy subscription status onto our membership status. */
export function membershipStatusFor(status: unknown): 'active' | 'cancelled' | 'expired' {
    if (status === 'active' || status === 'on_trial' || status === 'past_due') {
        return 'active'
    }
    return status === 'cancelled' ? 'cancelled' : 'expired'
}
