import type { FetchFn } from '../context.ts'
import type { Env } from '../env.ts'
import { z } from 'zod'
import { hmacSha256Hex, timingSafeEqual } from '../lib/crypto.ts'

export const PAYOS_API_BASE = 'https://api-merchant.payos.vn'
const REQUEST_TIMEOUT_MS = 8000

export type PayosConfig = {
    clientId: string
    apiKey: string
    checksumKey: string
}

export type PayosLinkInput = {
    orderCode: number
    amount: number
    description: string
    itemName: string
    returnUrl: string
    cancelUrl: string
    expiredAt: number
}

const createResponseSchema = z.object({
    code: z.string(),
    desc: z.string().optional(),
    data: z.object({ checkoutUrl: z.string().url(), paymentLinkId: z.string().optional() }).nullable().optional(),
})

export const payosWebhookSchema = z.object({
    code: z.string(),
    desc: z.string().optional(),
    success: z.boolean().optional(),
    data: z.record(z.string(), z.unknown()),
    signature: z.string().regex(/^[0-9a-f]{64}$/i),
})

export const payosPaymentSchema = z.object({
    orderCode: z.number().int().positive(),
    amount: z.number().int().nonnegative(),
    code: z.string(),
    reference: z.string().nullish(),
    paymentLinkId: z.string().nullish(),
})

export function payosConfig(env: Env): PayosConfig | null {
    const { PAYOS_CLIENT_ID: clientId, PAYOS_API_KEY: apiKey, PAYOS_CHECKSUM_KEY: checksumKey } = env
    return clientId && apiKey && checksumKey ? { clientId, apiKey, checksumKey } : null
}

function sortKeys(value: unknown): unknown {
    if (Array.isArray(value)) {
        return value.map(sortKeys)
    }
    if (typeof value === 'object' && value !== null) {
        const entries = Object.entries(value).sort(([left], [right]) => left.localeCompare(right))
        return Object.fromEntries(entries.map(([key, inner]) => [key, sortKeys(inner)]))
    }
    return value
}

function signatureValue(value: unknown): string {
    if (value === null || value === undefined || value === 'null' || value === 'undefined') {
        return ''
    }
    if (typeof value === 'object') {
        return JSON.stringify(sortKeys(value))
    }
    return String(value)
}

/** payOS checksum input: keys sorted alphabetically, `key=value` joined with `&`. */
export function payosDataString(data: Readonly<Record<string, unknown>>): string {
    return Object.keys(data)
        .filter(key => data[key] !== undefined)
        .sort()
        .map(key => `${key}=${signatureValue(data[key])}`)
        .join('&')
}

export async function verifyPayosSignature(
    data: Readonly<Record<string, unknown>>,
    signature: string,
    checksumKey: string,
): Promise<boolean> {
    const expected = await hmacSha256Hex(checksumKey, payosDataString(data))
    return timingSafeEqual(expected, signature.toLowerCase())
}

export async function payosRequestSignature(input: PayosLinkInput, checksumKey: string): Promise<string> {
    const message = `amount=${input.amount}&cancelUrl=${input.cancelUrl}&description=${input.description}`
        + `&orderCode=${input.orderCode}&returnUrl=${input.returnUrl}`
    return hmacSha256Hex(checksumKey, message)
}

/** POST /v2/payment-requests; returns the hosted checkout URL. */
export async function createPayosPaymentLink(
    fetchFn: FetchFn,
    config: PayosConfig,
    input: PayosLinkInput,
): Promise<{ checkoutUrl: string, paymentLinkId: string | null }> {
    const body = {
        orderCode: input.orderCode,
        amount: input.amount,
        description: input.description,
        items: [{ name: input.itemName, quantity: 1, price: input.amount }],
        returnUrl: input.returnUrl,
        cancelUrl: input.cancelUrl,
        expiredAt: input.expiredAt,
        signature: await payosRequestSignature(input, config.checksumKey),
    }
    const response = await fetchFn(`${PAYOS_API_BASE}/v2/payment-requests`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-client-id': config.clientId, 'x-api-key': config.apiKey },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
    const parsed = createResponseSchema.safeParse(await response.json())
    if (!response.ok || !parsed.success || parsed.data.code !== '00' || !parsed.data.data) {
        throw new Error(`payOS create link failed (${response.status}${parsed.success ? ` code ${parsed.data.code}` : ''})`)
    }
    return { checkoutUrl: parsed.data.data.checkoutUrl, paymentLinkId: parsed.data.data.paymentLinkId ?? null }
}
