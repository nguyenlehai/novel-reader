import type { AppId } from '@truyen/shared'
import type { FetchFn } from '../context.ts'
import type { Env } from '../env.ts'
import type { Logger } from '../log.ts'
import { perAppValue } from '../env.ts'
import { sha256Hex } from '../lib/crypto.ts'

const DEFAULT_GRAPH_VERSION = 'v23.0'
const TIMEOUT_MS = 3000

export type MetaConfig = {
    pixelId: string
    token: string
    version: string
}

export type PurchaseEvent = {
    orderId: string
    userId: string
    email: string | null
    productId: string
    value: number
    currency: string
    eventTime: number
    sourceUrl: string | null
}

export function metaConfig(env: Env, appId: AppId): MetaConfig | null {
    const pixelId = perAppValue(env.META_PIXEL_ID, appId)
    const token = perAppValue(env.META_CAPI_TOKEN, appId)
    if (!pixelId || !token || !/^\d+$/.test(pixelId)) {
        return null
    }
    return { pixelId, token, version: env.META_GRAPH_VERSION || DEFAULT_GRAPH_VERSION }
}

async function eventBody(event: PurchaseEvent): Promise<unknown> {
    const email = event.email ? [await sha256Hex(event.email.trim().toLowerCase())] : undefined
    return {
        data: [{
            event_name: 'Purchase',
            event_time: Math.floor(event.eventTime / 1000),
            event_id: event.orderId,
            action_source: 'website',
            event_source_url: event.sourceUrl ?? undefined,
            user_data: { em: email, external_id: [await sha256Hex(event.userId)] },
            custom_data: {
                currency: event.currency,
                value: event.value,
                content_ids: [event.productId],
                content_type: 'product',
                order_id: event.orderId,
            },
        }],
    }
}

/**
 * Sends a Purchase event to the Meta Conversions API. event_id = order id so the browser
 * Pixel event deduplicates. Failures are logged and never thrown (webhooks must not fail).
 */
export async function sendMetaPurchase(
    fetchFn: FetchFn,
    config: MetaConfig,
    event: PurchaseEvent,
    logger: Logger,
): Promise<void> {
    try {
        const url = `https://graph.facebook.com/${config.version}/${config.pixelId}/events`
            + `?access_token=${encodeURIComponent(config.token)}`
        const response = await fetchFn(url, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(await eventBody(event)),
            signal: AbortSignal.timeout(TIMEOUT_MS),
        })
        if (!response.ok) {
            logger.warn('meta_capi_rejected', { status: response.status })
        }
    }
    catch (error) {
        // Only the error name: a message could echo the request URL, which carries the token.
        logger.warn('meta_capi_failed', { error: error instanceof Error ? error.name : 'unknown' })
    }
}
