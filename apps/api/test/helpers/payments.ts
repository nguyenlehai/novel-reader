import { createHmac } from 'node:crypto'

export const PAYOS_ENV = {
    PAYOS_CLIENT_ID: 'payos-client',
    PAYOS_API_KEY: 'payos-api-key',
    PAYOS_CHECKSUM_KEY: 'payos-checksum-key-for-tests',
}

export const LEMON_ENV = {
    LEMONSQUEEZY_API_KEY: 'ls-api-key',
    LEMONSQUEEZY_STORE_ID: '4242',
    LEMONSQUEEZY_VARIANTS: 'us-499=111,us-plus-month=222',
    LEMONSQUEEZY_WEBHOOK_SECRET: 'ls-webhook-secret',
}

/** Independent implementation of the payOS checksum (sorted keys, null -> ''), via node:crypto. */
export function payosSign(data: Record<string, unknown>, key: string): string {
    const query = Object.keys(data)
        .sort()
        .map(name => `${name}=${data[name] === null || data[name] === undefined ? '' : String(data[name])}`)
        .join('&')
    return createHmac('sha256', key).update(query).digest('hex')
}

export function payosWebhookBody(orderCode: number, amount: number, key: string, overrides: Record<string, unknown> = {}) {
    const data = {
        orderCode,
        amount,
        description: 'TTN123456',
        accountNumber: '12345678',
        reference: `FT${orderCode}`,
        transactionDateTime: '2026-11-13 10:05:00',
        currency: 'VND',
        paymentLinkId: 'plink-1',
        code: '00',
        desc: 'success',
        counterAccountBankId: '',
        counterAccountBankName: '',
        counterAccountName: null,
        counterAccountNumber: null,
        virtualAccountName: null,
        virtualAccountNumber: '',
        ...overrides,
    }
    return { code: '00', desc: 'success', success: true, data, signature: payosSign(data, key) }
}

export function lemonSign(rawBody: string, secret: string): string {
    return createHmac('sha256', secret).update(rawBody).digest('hex')
}
