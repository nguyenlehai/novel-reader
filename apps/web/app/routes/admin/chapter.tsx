import type { Route } from './+types/chapter'
import type { AdminChapterPage } from '~/lib/admin.server'
import { adminChapterSchema, ApiError, countWords } from '@truyen/shared'
import { useState } from 'react'
import { data, Form, Link, redirect, useActionData } from 'react-router'
import { Button } from '~/components/ui/button'
import { adminCall, adminError, requireAdmin } from '~/lib/admin.server'
import { market, paths } from '~/lib/market'
import { pageMeta } from '~/lib/seo'

export function meta() {
    return pageMeta({ title: 'Admin · Chapter', description: market.brand, noindex: true })
}

function chapterNoFrom(value: string): number {
    const chapterNo = Number(value)
    if (!Number.isInteger(chapterNo) || chapterNo < 1) {
        throw data(null, { status: 404 })
    }
    return chapterNo
}

export async function loader({ request, params }: Route.LoaderArgs) {
    const chapterNo = chapterNoFrom(params.chapterNo)
    await requireAdmin(request, paths.adminChapter(params.slug, chapterNo))
    try {
        const { result, headers } = await adminCall<AdminChapterPage>(request, `stories/${params.slug}/chapters/${chapterNo}`)
        return data({ slug: params.slug, chapterNo, page: result as AdminChapterPage | null }, { headers })
    }
    catch (error: unknown) {
        if (error instanceof ApiError && error.code === 'NOT_FOUND') {
            return data({ slug: params.slug, chapterNo, page: null as AdminChapterPage | null })
        }
        throw error
    }
}

export async function action({ request, params }: Route.ActionArgs) {
    const chapterNo = chapterNoFrom(params.chapterNo)
    await requireAdmin(request, paths.adminChapter(params.slug, chapterNo))
    const form = await request.formData()
    const parsed = adminChapterSchema.safeParse({
        title: form.get('title'),
        body: String(form.get('body') ?? ''),
        status: form.get('status'),
        reviewedBy: form.get('reviewedBy') ?? '',
    })
    if (!parsed.success) {
        return data({ ok: false as const, message: parsed.error.issues.map(issue => `${issue.path.join('.')}: ${issue.message}`).join('; ') }, { status: 400 })
    }
    if (parsed.data.status === 'published' && !parsed.data.reviewedBy) {
        return data({ ok: false as const, message: 'Chương xuất bản phải có biên tập viên duyệt (reviewedBy).' }, { status: 400 })
    }
    try {
        await adminCall(request, `stories/${params.slug}/chapters/${chapterNo}`, { method: 'PUT', body: parsed.data })
        throw redirect(paths.adminStory(params.slug))
    }
    catch (error: unknown) {
        return adminError(error)
    }
}

export default function AdminChapter({ loaderData }: Route.ComponentProps) {
    const result = useActionData<typeof action>()
    const { slug, chapterNo, page } = loaderData
    const [body, setBody] = useState(page?.body ?? '')
    return (
        <div className="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-8">
            <Link to={paths.adminStory(slug)} className="text-sm text-muted">← {slug}</Link>
            <h1 className="font-serif text-2xl font-bold">Chapter {chapterNo}</h1>
            <Form method="post" className="flex flex-col gap-4">
                <label className="flex flex-col gap-1 text-sm">
                    <span className="font-medium">Title</span>
                    <input name="title" defaultValue={page?.chapter.title} className="h-10 rounded-lg border border-border bg-surface px-3" />
                </label>
                <label className="flex flex-col gap-1 text-sm">
                    <span className="font-medium">Body (đoạn cách nhau bằng 1 dòng trống) · {countWords(body)} words</span>
                    <textarea name="body" rows={22} value={body} onChange={event => setBody(event.target.value)} className="rounded-lg border border-border bg-surface p-3 font-serif leading-relaxed" />
                </label>
                <div className="grid gap-4 sm:grid-cols-2">
                    <label className="flex flex-col gap-1 text-sm">
                        <span className="font-medium">Status</span>
                        <select name="status" defaultValue={page?.chapter.status ?? 'draft'} className="h-10 rounded-lg border border-border bg-surface px-3">
                            <option value="draft">draft (noindex, ẩn)</option>
                            <option value="published">published</option>
                        </select>
                    </label>
                    <label className="flex flex-col gap-1 text-sm">
                        <span className="font-medium">Reviewed by (biên tập viên)</span>
                        <input name="reviewedBy" defaultValue={page?.chapter.reviewedBy} className="h-10 rounded-lg border border-border bg-surface px-3" />
                    </label>
                </div>
                <Button type="submit" className="self-start">Save chapter</Button>
                {result && !result.ok && <p role="alert" className="text-sm text-action">{result.message}</p>}
            </Form>
        </div>
    )
}
