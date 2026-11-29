import type { StorySummary } from '@truyen/shared'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { StoryRow, StoryTile } from './story-card'

type SectionProps = {
    title: string
    action?: { to: string, label: string }
    children: ReactNode
}

export function Section({ title, action, children }: SectionProps) {
    return (
        <section className="flex min-w-0 flex-col gap-3">
            <div className="flex items-end justify-between gap-2">
                <h2 className="font-serif text-xl font-bold">{title}</h2>
                {action && (
                    <Link to={action.to} className="text-sm font-medium text-action hover:underline">
                        {action.label}
                    </Link>
                )}
            </div>
            {children}
        </section>
    )
}

export function TileRail({ stories }: { stories: StorySummary[] }) {
    return (
        <div className="-mx-4 flex gap-4 overflow-x-auto px-4 pb-2 [scrollbar-width:thin]">
            {stories.map(story => <StoryTile key={story.storyId} story={story} />)}
        </div>
    )
}

export function RowList({ stories, ranked = false }: { stories: StorySummary[], ranked?: boolean }) {
    return (
        <ol className="flex flex-col divide-y divide-border rounded-xl border border-border bg-surface">
            {stories.map((story, index) => (
                <li key={story.storyId}>
                    <StoryRow story={story} rank={ranked ? index + 1 : undefined} />
                </li>
            ))}
        </ol>
    )
}
