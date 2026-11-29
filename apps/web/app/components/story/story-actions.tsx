import type { StoryDetail } from '@truyen/shared'
import { BookmarkCheck, BookmarkPlus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Button } from '~/components/ui/button'
import { t } from '~/lib/i18n'
import { getLocalEntry, saveLocalProgress, setLocalFollowed } from '~/lib/local-library'
import { paths } from '~/lib/market'

type StoryActionsProps = {
    story: StoryDetail
}

/** Read/continue + follow buttons. Progress comes from the device so it works for guests. */
export function StoryActions({ story }: StoryActionsProps) {
    const [lastChapter, setLastChapter] = useState<number | null>(null)
    const [followed, setFollowed] = useState(false)

    useEffect(() => {
        const entry = getLocalEntry(story.slug)
        setLastChapter(entry?.lastChapterNo ?? null)
        setFollowed(entry?.followed ?? false)
    }, [story.slug])

    const toggleFollow = () => {
        const next = !followed
        if (!getLocalEntry(story.slug)) {
            saveLocalProgress({
                slug: story.slug,
                title: story.title,
                author: story.author,
                coverHue: story.coverHue,
                lastChapterNo: 1,
                followed: next,
            })
        }
        else {
            setLocalFollowed(story.slug, next)
        }
        setFollowed(next)
    }

    return (
        <div className="flex flex-wrap gap-2">
            <Button asChild size="lg">
                <Link to={paths.chapter(story.slug, lastChapter ?? 1)}>
                    {lastChapter && lastChapter > 1 ? `${t('story.continue')} ${lastChapter}` : t('story.readFromStart')}
                </Link>
            </Button>
            <Button size="lg" variant="outline" onClick={toggleFollow} aria-pressed={followed}>
                {followed ? <BookmarkCheck className="size-4" /> : <BookmarkPlus className="size-4" />}
                {followed ? t('story.followed') : t('story.follow')}
            </Button>
        </div>
    )
}
