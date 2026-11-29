import type { Route } from './+types/story'
import type { AdminStoryPage } from '~/lib/admin.server'
import { adminStorySchema, ApiError } from '@truyen/shared'
import { data, Form, Link, redirect, useActionData } from 'react-router'
import { Button } from '~/components/ui/button'
import { adminCall, adminError, parseList, requireAdmin } from '~/lib/admin.server'
import { market, paths } from '~/lib/market'
import { pageMeta } from '~/lib/seo'

export function meta() {
    return pageMeta({ title: 'Admin · Story', description: market.brand, noindex: true })
}

export async function loader({ request, params }: Route.LoaderArgs) {
    await requireAdmin(request, paths.adminStory(params.slug))
    if (params.slug === 'new') {
        return data({ page: null as AdminStoryPage | null })
    }
    try {
        const { result, headers } = await adminCall<AdminStoryPage>(request, `stories/${params.slug}`)
        return data({ page: result as AdminStoryPage | null }, { headers })
    }
    catch (error: unknown) {
        if (error instanceof ApiError && error.code === 'NOT_FOUND') {
            throw data(null, { status: 404 })
        }
        throw error
    }
}

export async function action({ request, params }: Route.ActionArgs) {
    await requireAdmin(request, paths.adminStory(params.slug))
    const form = await request.formData()
    const parsed = adminStorySchema.safeParse({
        slug: String(form.get('slug') ?? '').trim(),
        title: form.get('title'),
        author: form.get('author'),
        synopsis: form.get('synopsis'),
        coverHue: Number(form.get('coverHue')),
        genres: parseList(form.get('genres')),
        tags: parseList(form.get('tags')),
        status: form.get('status'),
        audience: form.get('audience'),
        freeChapters: Number(form.get('freeChapters')),
        memberIncluded: form.get('memberIncluded') === 'on',
        aiLabel: form.get('aiLabel'),
        heatLevel: Number(form.get('heatLevel')),
        contentWarnings: parseList(form.get('contentWarnings')),
        rightsNote: form.get('rightsNote'),
    })
    if (!parsed.success) {
        return data({ ok: false as const, message: parsed.error.issues.map(issue => `${issue.path.join('.')}: ${issue.message}`).join('; ') }, { status: 400 })
    }
    try {
        const isNew = params.slug === 'new'
        await adminCall(request, isNew ? 'stories' : `stories/${params.slug}`, { method: isNew ? 'POST' : 'PUT', body: parsed.data })
        throw redirect(paths.adminStory(parsed.data.slug))
    }
    catch (error: unknown) {
        return adminError(error)
    }
}

function Field({ label, name, defaultValue, type = 'text', hint }: { label: string, name: string, defaultValue?: string | number, type?: string, hint?: string }) {
    return (
        <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">{label}</span>
            <input name={name} type={type} defaultValue={defaultValue} className="h-10 rounded-lg border border-border bg-surface px-3" />
            {hint && <span className="text-xs text-muted">{hint}</span>}
        </label>
    )
}

export default function AdminStory({ loaderData }: Route.ComponentProps) {
    const result = useActionData<typeof action>()
    const story = loaderData.page?.story
    const chapters = loaderData.page?.chapters ?? []
    const nextNo = chapters.reduce((max, chapter) => Math.max(max, chapter.chapterNo), 0) + 1
    return (
        <div className="mx-auto flex max-w-4xl flex-col gap-6 px-4 py-8">
            <Link to={paths.admin()} className="text-sm text-muted">← Admin</Link>
            <h1 className="font-serif text-2xl font-bold">{story?.title ?? 'New story'}</h1>
            <Form method="post" className="grid gap-4 sm:grid-cols-2">
                <Field label="Slug" name="slug" defaultValue={story?.slug} hint="a-z, 0-9, dấu gạch ngang" />
                <Field label="Title" name="title" defaultValue={story?.title} />
                <Field label="Author" name="author" defaultValue={story?.author} />
                <Field label="Cover hue (0–359)" name="coverHue" type="number" defaultValue={story?.coverHue ?? 160} />
                <Field label="Genres (comma)" name="genres" defaultValue={story?.genres.join(', ')} hint={market.genres.map(genre => genre.slug).join(', ')} />
                <Field label="Tags (comma)" name="tags" defaultValue={story?.tags.join(', ')} />
                <label className="flex flex-col gap-1 text-sm sm:col-span-2">
                    <span className="font-medium">Synopsis</span>
                    <textarea name="synopsis" rows={4} defaultValue={story?.synopsis} className="rounded-lg border border-border bg-surface p-3" />
                </label>
                <label className="flex flex-col gap-1 text-sm">
                    <span className="font-medium">Status</span>
                    <select name="status" defaultValue={story?.status ?? 'ongoing'} className="h-10 rounded-lg border border-border bg-surface px-3">
                        <option value="ongoing">ongoing</option>
                        <option value="completed">completed</option>
                    </select>
                </label>
                <label className="flex flex-col gap-1 text-sm">
                    <span className="font-medium">Audience</span>
                    <select name="audience" defaultValue={story?.audience ?? 'all'} className="h-10 rounded-lg border border-border bg-surface px-3">
                        <option value="all">all</option>
                        <option value="male">male</option>
                        <option value="female">female</option>
                    </select>
                </label>
                <Field label="Free chapters" name="freeChapters" type="number" defaultValue={story?.freeChapters ?? market.freeChapters} />
                <Field label="Heat level (0–5)" name="heatLevel" type="number" defaultValue={story?.heatLevel ?? 0} />
                <Field label="AI label" name="aiLabel" defaultValue={story?.aiLabel} />
                <Field label="Content warnings (comma)" name="contentWarnings" defaultValue={story?.contentWarnings.join(', ')} />
                <Field label="Rights note (bản quyền / hợp đồng)" name="rightsNote" defaultValue={story?.rightsNote} />
                <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" name="memberIncluded" defaultChecked={story?.memberIncluded ?? true} />
                    Member library
                </label>
                <div className="sm:col-span-2">
                    <Button type="submit">Save</Button>
                    {result && !result.ok && <p role="alert" className="mt-2 text-sm text-action">{result.message}</p>}
                </div>
            </Form>
            {story && (
                <section className="flex flex-col gap-3">
                    <div className="flex items-center justify-between">
                        <h2 className="font-serif text-xl font-bold">Chapters</h2>
                        <Button asChild size="sm"><Link to={paths.adminChapter(story.slug, nextNo)}>+ Chapter {nextNo}</Link></Button>
                    </div>
                    <ul className="divide-y divide-border text-sm">
                        {chapters.map(chapter => (
                            <li key={chapter.chapterNo} className="flex items-center justify-between py-2">
                                <Link to={paths.adminChapter(story.slug, chapter.chapterNo)} className="hover:text-action">{chapter.chapterNo}. {chapter.title}</Link>
                                <span className="text-xs text-muted">{chapter.status} · {chapter.reviewedBy || 'chưa duyệt'}</span>
                            </li>
                        ))}
                    </ul>
                </section>
            )}
        </div>
    )
}
