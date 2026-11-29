import type { Route } from './+types/reader.progress'
import { libraryUpdateSchema, readingSchema } from '@truyen/shared'
import { data } from 'react-router'
import { apiEnabled, apiFetch } from '~/lib/api.server'
import { hasSession, withAuth } from '~/lib/session.server'

/** Background sync of reading progress + reading time (feeds the realm/streak badges). */
export async function action({ request }: Route.ActionArgs) {
    if (!apiEnabled() || !(await hasSession(request))) {
        return data({ ok: false }, { status: 200 })
    }
    const form = await request.formData()
    const slug = String(form.get('slug') ?? '')
    const library = libraryUpdateSchema.safeParse({ lastChapterNo: Number(form.get('chapterNo')) })
    const reading = readingSchema.safeParse({ seconds: Number(form.get('seconds')) })
    if (!/^[a-z0-9-]{1,120}$/.test(slug) || !library.success || !reading.success) {
        return data({ ok: false }, { status: 400 })
    }
    try {
        const { headers } = await withAuth(request, async (token) => {
            await apiFetch(`me/library/${slug}`, { method: 'PUT', body: library.data, token })
            await apiFetch('me/reading', { method: 'POST', body: reading.data, token })
            return true
        })
        return data({ ok: true }, { headers })
    }
    catch (error: unknown) {
        console.error(JSON.stringify({ event: 'progress_sync_failed', message: String(error) }))
        return data({ ok: false }, { status: 202 })
    }
}
