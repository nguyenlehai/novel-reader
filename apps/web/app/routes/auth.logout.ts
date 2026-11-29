import type { Route } from './+types/auth.logout'
import { redirect } from 'react-router'
import { apiEnabled, apiFetch } from '~/lib/api.server'
import { clearTokens, readTokens } from '~/lib/session.server'

export async function action({ request }: Route.ActionArgs) {
    const { refreshToken } = await readTokens(request)
    if (refreshToken && apiEnabled()) {
        try {
            await apiFetch('auth/logout', { method: 'POST', body: { refreshToken } })
        }
        catch (error: unknown) {
            console.error(JSON.stringify({ event: 'logout_revoke_failed', message: String(error) }))
        }
    }
    throw redirect('/', { headers: await clearTokens() })
}

export function loader() {
    throw redirect('/')
}
