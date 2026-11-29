import type { MePayload } from '@truyen/shared'
import type { CheckoutResponse } from '../src/handlers/payments.ts'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'

import { describe, it } from 'node:test'
import { createHarness } from './helpers/harness.ts'
import { LEMON_ENV, lemonSign, PAYOS_ENV, payosSign, payosWebhookBody } from './helpers/payments.ts'

type Completion = { fulfilled: boolean, wallet: MePayload['wallet'], membership: MePayload['membership'] }

describe('sandbox checkout', () => {
    it('creates a pending order, completes it once and credits the paid bucket', async () => {
        const harness = createHarness()
        const tokens = await harness.signIn('truyen-vn')
        const checkout = await harness.call<CheckoutResponse>('POST', '/v1/truyen-vn/me/checkout', {
            token: tokens.accessToken,
            idempotencyKey: 'checkout-0001',
            body: { productId: 'vn-50k' },
        })
        assert.equal(checkout.status, 200)
        assert.equal(checkout.data.sandbox, true)
        assert.equal(checkout.data.checkoutUrl, `https://truyentien.test/vi?sandboxOrder=${checkout.data.orderId}`)
        const replay = await harness.call<CheckoutResponse>('POST', '/v1/truyen-vn/me/checkout', {
            token: tokens.accessToken,
            idempotencyKey: 'checkout-0001',
            body: { productId: 'vn-50k' },
        })
        assert.equal(replay.data.orderId, checkout.data.orderId)

        const complete = () => harness.call<Completion>('POST', '/v1/truyen-vn/me/sandbox/complete', {
            token: tokens.accessToken,
            body: { orderId: checkout.data.orderId },
        })
        const first = await complete()
        assert.equal(first.data.fulfilled, true)
        assert.deepEqual(first.data.wallet, { paid: 525, bonus: 0, total: 525 })
        const second = await complete()
        assert.equal(second.data.fulfilled, false)
        assert.equal(second.data.wallet.paid, 525)

        const intruder = await harness.signIn('truyen-vn', { sub: 'intruder', email: 'x@example.test' })
        const stolen = await harness.call('POST', '/v1/truyen-vn/me/sandbox/complete', {
            token: intruder.accessToken,
            body: { orderId: checkout.data.orderId },
        })
        assert.equal(stolen.status, 404)
    })

    it('activates a membership for the plan period', async () => {
        const harness = createHarness()
        const tokens = await harness.signIn('novel-us')
        const checkout = await harness.call<CheckoutResponse>('POST', '/v1/novel-us/me/checkout', {
            token: tokens.accessToken,
            idempotencyKey: 'checkout-plus-1',
            body: { productId: 'us-plus-month' },
        })
        const done = await harness.call<Completion>('POST', '/v1/novel-us/me/sandbox/complete', {
            token: tokens.accessToken,
            body: { orderId: checkout.data.orderId },
        })
        assert.equal(done.data.membership?.status, 'active')
        assert.equal(done.data.membership?.currentPeriodEnd, harness.now() + 30 * 86_400_000)
        const order = await harness.call<{ order: { status: string } }>('GET', `/v1/novel-us/me/orders/${checkout.data.orderId}`, {
            token: tokens.accessToken,
        })
        assert.equal(order.data.order.status, 'paid')
    })

    it('validates products and pauses when no provider or sandbox is configured', async () => {
        const harness = createHarness()
        const tokens = await harness.signIn('truyen-vn')
        const foreign = await harness.call('POST', '/v1/truyen-vn/me/checkout', {
            token: tokens.accessToken,
            idempotencyKey: 'checkout-bad-1',
            body: { productId: 'us-099' },
        })
        assert.equal(foreign.status, 400)
        const closed = createHarness({ env: { SANDBOX_PAYMENTS: '0' } })
        const closedTokens = await closed.signIn('truyen-vn')
        const paused = await closed.call('POST', '/v1/truyen-vn/me/checkout', {
            token: closedTokens.accessToken,
            idempotencyKey: 'checkout-off-1',
            body: { productId: 'vn-10k' },
        })
        assert.equal(paused.status, 503)
        assert.equal(paused.error?.code, 'REMOTE_PAUSED')
        const noSandbox = await closed.call('POST', '/v1/truyen-vn/me/sandbox/complete', {
            token: closedTokens.accessToken,
            body: { orderId: '123' },
        })
        assert.equal(noSandbox.status, 404)
    })
})

describe('payOS', () => {
    it('creates a signed payment link and settles the webhook exactly once', async () => {
        const harness = createHarness({
            env: { ...PAYOS_ENV, META_PIXEL_ID: '987654321', META_CAPI_TOKEN: 'meta-token' },
            respond: (url) => {
                if (url.startsWith('https://graph.facebook.com/')) {
                    return new Response('{"error":"boom"}', { status: 500 })
                }
                return Response.json({ code: '00', desc: 'success', data: { checkoutUrl: 'https://pay.payos.vn/web/abc', paymentLinkId: 'abc' } })
            },
        })
        const tokens = await harness.signIn('truyen-vn')
        const checkout = await harness.call<CheckoutResponse>('POST', '/v1/truyen-vn/me/checkout', {
            token: tokens.accessToken,
            idempotencyKey: 'payos-checkout-1',
            body: { productId: 'vn-50k' },
        })
        assert.equal(checkout.data.checkoutUrl, 'https://pay.payos.vn/web/abc')
        assert.equal(checkout.data.sandbox, false)
        const outbound = harness.outbound[0]
        assert.equal(outbound?.url, 'https://api-merchant.payos.vn/v2/payment-requests')
        const sent = JSON.parse(String(outbound?.init?.body)) as Record<string, string | number>
        const expected = createHmac('sha256', PAYOS_ENV.PAYOS_CHECKSUM_KEY)
            .update(`amount=${sent.amount}&cancelUrl=${sent.cancelUrl}&description=${sent.description}&orderCode=${sent.orderCode}&returnUrl=${sent.returnUrl}`)
            .digest('hex')
        assert.equal(sent.signature, expected)
        assert.equal(sent.amount, 50_000)
        assert.ok(String(sent.description).length <= 9)

        const orderCode = Number(checkout.data.orderId)
        const body = payosWebhookBody(orderCode, 50_000, PAYOS_ENV.PAYOS_CHECKSUM_KEY)
        const forged = { ...body, data: { ...body.data, amount: 1 }, signature: payosSign({ ...body.data, amount: 1 }, 'wrong-key') }
        assert.equal((await harness.call('POST', '/v1/truyen-vn/webhooks/payos', { body: forged })).status, 401)
        const first = await harness.call<{ fulfilled: boolean }>('POST', '/v1/truyen-vn/webhooks/payos', { body })
        const replay = await harness.call<{ duplicate: boolean }>('POST', '/v1/truyen-vn/webhooks/payos', { body })
        assert.equal(first.status, 200, 'a failing Meta CAPI call never breaks the webhook')
        assert.equal(first.data.fulfilled, true)
        assert.equal(replay.data.duplicate, true)
        const me = await harness.call<MePayload>('GET', '/v1/truyen-vn/me', { token: tokens.accessToken })
        assert.equal(me.data.wallet.paid, 525)

        const meta = harness.outbound.find(call => call.url.startsWith('https://graph.facebook.com/'))
        const event = (JSON.parse(String(meta?.init?.body)) as { data: Array<Record<string, unknown>> }).data[0]
        assert.equal(event?.event_name, 'Purchase')
        assert.equal(event?.event_id, checkout.data.orderId)
    })

    it('ignores amount mismatches and the payOS test webhook', async () => {
        const harness = createHarness({ env: PAYOS_ENV, respond: () => Response.json({ code: '00', data: { checkoutUrl: 'https://pay.payos.vn/web/x' } }) })
        const tokens = await harness.signIn('truyen-vn')
        const checkout = await harness.call<CheckoutResponse>('POST', '/v1/truyen-vn/me/checkout', {
            token: tokens.accessToken,
            idempotencyKey: 'payos-checkout-2',
            body: { productId: 'vn-10k' },
        })
        const wrongAmount = payosWebhookBody(Number(checkout.data.orderId), 1_000, PAYOS_ENV.PAYOS_CHECKSUM_KEY)
        const mismatch = await harness.call<{ ignored: string }>('POST', '/v1/truyen-vn/webhooks/payos', { body: wrongAmount })
        assert.equal(mismatch.data.ignored, 'amount-mismatch')
        const probe = await harness.call<{ ignored: string }>('POST', '/v1/truyen-vn/webhooks/payos', {
            body: payosWebhookBody(123, 3_000, PAYOS_ENV.PAYOS_CHECKSUM_KEY),
        })
        assert.equal(probe.status, 200)
        assert.equal(probe.data.ignored, 'unknown-order')
        const me = await harness.call<MePayload>('GET', '/v1/truyen-vn/me', { token: tokens.accessToken })
        assert.equal(me.data.wallet.total, 0)
    })
})

describe('lemon Squeezy', () => {
    function signedCall(harness: ReturnType<typeof createHarness>, payload: unknown, secret = LEMON_ENV.LEMONSQUEEZY_WEBHOOK_SECRET) {
        const rawBody = JSON.stringify(payload)
        return harness.call<{ fulfilled?: boolean, duplicate?: boolean }>('POST', '/v1/novel-us/webhooks/lemonsqueezy', {
            rawBody,
            headers: { 'x-signature': lemonSign(rawBody, secret), 'x-event-name': 'test' },
        })
    }

    it('creates a checkout with custom data and credits coins from order_created once', async () => {
        const harness = createHarness({
            env: LEMON_ENV,
            respond: () => Response.json({ data: { attributes: { url: 'https://moonquill.lemonsqueezy.com/checkout/custom/xyz' } } }),
        })
        const tokens = await harness.signIn('novel-us')
        const checkout = await harness.call<CheckoutResponse>('POST', '/v1/novel-us/me/checkout', {
            token: tokens.accessToken,
            idempotencyKey: 'ls-checkout-1',
            body: { productId: 'us-499' },
        })
        assert.equal(checkout.data.checkoutUrl, 'https://moonquill.lemonsqueezy.com/checkout/custom/xyz')
        const sent = JSON.parse(String(harness.outbound[0]?.init?.body)) as {
            data: { attributes: { checkout_data: { custom: Record<string, string> } }, relationships: { variant: { data: { id: string } } } }
        }
        assert.equal(sent.data.relationships.variant.data.id, '111')
        assert.deepEqual(sent.data.attributes.checkout_data.custom, {
            app_id: 'novel-us',
            user_id: tokens.user.userId,
            product_id: 'us-499',
            order_id: checkout.data.orderId,
        })
        const event = {
            meta: { event_name: 'order_created', custom_data: sent.data.attributes.checkout_data.custom },
            data: { type: 'orders', id: '9001', attributes: { status: 'paid', currency: 'USD', total: 499, updated_at: '2026-11-13T03:01:00Z' } },
        }
        assert.equal((await signedCall(harness, event, 'wrong-secret')).status, 401)
        assert.equal((await signedCall(harness, event)).data.fulfilled, true)
        assert.equal((await signedCall(harness, event)).data.duplicate, true)
        const me = await harness.call<MePayload>('GET', '/v1/novel-us/me', { token: tokens.accessToken })
        assert.equal(me.data.wallet.paid, 550)
    })

    it('mirrors subscription state into the membership', async () => {
        const harness = createHarness({ env: LEMON_ENV })
        const tokens = await harness.signIn('novel-us')
        const custom = { app_id: 'novel-us', user_id: tokens.user.userId, product_id: 'us-plus-month' }
        const renewsAt = '2026-12-13T03:00:00.000Z'
        const created = await signedCall(harness, {
            meta: { event_name: 'subscription_created', custom_data: custom },
            data: { id: 77, attributes: { status: 'active', renews_at: renewsAt, ends_at: null, updated_at: '2026-11-13T03:00:00Z' } },
        })
        assert.equal(created.status, 200)
        const active = await harness.call<MePayload>('GET', '/v1/novel-us/me', { token: tokens.accessToken })
        assert.equal(active.data.membership?.status, 'active')
        assert.equal(active.data.membership?.currentPeriodEnd, Date.parse(renewsAt))
        await signedCall(harness, {
            meta: { event_name: 'subscription_expired', custom_data: custom },
            data: { id: 77, attributes: { status: 'expired', ends_at: '2026-11-13T02:00:00Z', updated_at: '2026-11-13T03:05:00Z' } },
        })
        const expired = await harness.call<MePayload>('GET', '/v1/novel-us/me', { token: tokens.accessToken })
        assert.equal(expired.data.membership?.status, 'expired')
        const foreign = await signedCall(harness, {
            meta: { event_name: 'order_created', custom_data: { ...custom, app_id: 'truyen-vn' } },
            data: { id: 1, attributes: { status: 'paid' } },
        })
        assert.equal(foreign.status, 200)
    })
})
