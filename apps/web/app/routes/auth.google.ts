import type { AuthTokens } from '@truyen/shared'
import type { Route } from './+types/auth.google'
import { ApiError, googleAuthSchema } from '@truyen/shared'
import { data, redirect } from 'react-router'
import { apiFetch } from '~/lib/api.server'
import { safeRedirect } from '~/lib/market'
import { commitTokens } from '~/lib/session.server'

/** Exchanges a Google Identity Services credential for our session cookies (BFF pattern). */
export async function action({ request }: Route.ActionArgs) {
    const form = await request.formData()
    const parsed = googleAuthSchema.safeParse({ idToken: form.get('credential') })
    const redirectTo = safeRedirect(String(form.get('redirectTo') ?? '/'))
    if (!parsed.success) {
        return data({ ok: false, message: 'Invalid credential' }, { status: 400 })
    }
    try {
        const tokens = await apiFetch<AuthTokens>('auth/google', { method: 'POST', body: parsed.data })
        throw redirect(redirectTo, { headers: await commitTokens(tokens) })
    }
    catch (error: unknown) {
        if (error instanceof Response) {
            throw error
        }
        const message = error instanceof ApiError ? error.message : 'Sign-in failed'
        console.error(JSON.stringify({ event: 'google_sign_in_failed', message }))
        return data({ ok: false, message }, { status: 401 })
    }
}
