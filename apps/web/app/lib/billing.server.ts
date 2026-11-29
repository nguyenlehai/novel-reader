import type { CheckinResult, CheckoutResult } from '@truyen/shared'
import { ApiError, checkoutSchema } from '@truyen/shared'
import { data, redirect } from 'react-router'
import { apiEnabled, apiFetch } from './api.server'
import { market, paths } from './market'
import { hasSession, withAuth } from './session.server'

export type BillingActionResult = {
    ok: boolean
    message?: string
    granted?: number
}

const ORDER_ID = /^[\w-]{6,80}$/

function failureMessage(error: unknown): string {
    if (error instanceof ApiError) {
        if (error.code === 'CONFLICT') {
            return market.id === 'vn' ? 'Hôm nay bạn đã điểm danh rồi.' : 'You already checked in today.'
        }
        if (error.code === 'REMOTE_PAUSED') {
            return market.id === 'vn' ? 'Thanh toán đang bảo trì.' : 'Payments are paused for maintenance.'
        }
        return error.message
    }
    return market.id === 'vn' ? 'Có lỗi xảy ra, thử lại sau.' : 'Something went wrong. Please try again.'
}

/** Handles check-in, checkout and sandbox completion for the wallet and membership pages. */
export async function handleBillingAction(request: Request, returnPath: string) {
    if (!apiEnabled()) {
        return data<BillingActionResult>({ ok: false, message: failureMessage(new ApiError('REMOTE_PAUSED', 'paused')) })
    }
    if (!(await hasSession(request))) {
        throw redirect(paths.signIn(returnPath))
    }
    const form = await request.formData()
    const intent = String(form.get('intent') ?? '')
    const idempotencyKey = String(form.get('idempotencyKey') ?? '').slice(0, 120) || undefined
    try {
        if (intent === 'checkin') {
            const { data: result, headers } = await withAuth(request, token => apiFetch<CheckinResult>('me/checkin', { method: 'POST', token }))
            return data<BillingActionResult>({ ok: true, granted: result.granted }, { headers })
        }
        if (intent === 'checkout') {
            const input = checkoutSchema.parse({ productId: form.get('productId') })
            const { data: result } = await withAuth(request, token => apiFetch<CheckoutResult>('me/checkout', {
                method: 'POST',
                body: input,
                token,
                idempotencyKey,
            }))
            throw redirect(result.checkoutUrl)
        }
        if (intent === 'sandbox-complete') {
            const orderId = String(form.get('orderId') ?? '')
            if (!ORDER_ID.test(orderId)) {
                return data<BillingActionResult>({ ok: false, message: 'Invalid order' }, { status: 400 })
            }
            const { headers } = await withAuth(request, token => apiFetch('me/sandbox/complete', { method: 'POST', body: { orderId }, token }))
            throw redirect(returnPath, { headers })
        }
        return data<BillingActionResult>({ ok: false, message: 'Unknown action' }, { status: 400 })
    }
    catch (error: unknown) {
        if (error instanceof Response) {
            throw error
        }
        if (error instanceof ApiError && error.code === 'AUTH_REQUIRED') {
            throw redirect(paths.signIn(returnPath))
        }
        return data<BillingActionResult>({ ok: false, message: failureMessage(error) }, { status: 400 })
    }
}
