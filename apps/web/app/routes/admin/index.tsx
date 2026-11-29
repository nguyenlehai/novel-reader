import type { StoryDetail } from '@truyen/shared'
import type { Route } from './+types/index'
import { data, Form, Link } from 'react-router'
import { Badge } from '~/components/ui/badge'
import { Button } from '~/components/ui/button'
import { adminCall, requireAdmin } from '~/lib/admin.server'
import { formatDate } from '~/lib/i18n'
import { market, paths } from '~/lib/market'
import { pageMeta } from '~/lib/seo'

export function meta() {
    return pageMeta({ title: 'Admin', description: market.brand, noindex: true })
}

export async function loader({ request }: Route.LoaderArgs) {
    await requireAdmin(request, paths.admin())
    const { result, headers } = await adminCall<{ items: StoryDetail[] }>(request, 'stories')
    return data({ stories: result.items }, { headers })
}

export default function AdminHome({ loaderData }: Route.ComponentProps) {
    return (
        <div className="mx-auto flex max-w-5xl flex-col gap-6 px-4 py-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="font-serif text-3xl font-bold">{market.brand} · Admin</h1>
                <Form action={paths.adminStory('new')} className="flex gap-2">
                    <Button type="submit">+ {market.id === 'vn' ? 'Truyện mới' : 'New story'}</Button>
                </Form>
            </div>
            <table className="w-full text-left text-sm">
                <thead className="text-xs uppercase text-muted">
                    <tr><th className="py-2">Story</th><th>Status</th><th>Chapters</th><th>Free</th><th>Updated</th></tr>
                </thead>
                <tbody className="divide-y divide-border">
                    {loaderData.stories.map(story => (
                        <tr key={story.storyId}>
                            <td className="py-2"><Link to={paths.adminStory(story.slug)} className="font-semibold hover:text-action">{story.title}</Link></td>
                            <td><Badge tone={story.status === 'completed' ? 'hero' : 'muted'}>{story.status}</Badge></td>
                            <td>{story.chapterCount}</td>
                            <td>{story.freeChapters}</td>
                            <td>{formatDate(story.updatedAt)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    )
}
