import type { ChapterPayload } from '@truyen/shared'
import { ChevronLeft, ChevronRight, List } from 'lucide-react'
import { Link } from 'react-router'
import { Button } from '~/components/ui/button'
import { t } from '~/lib/i18n'
import { paths } from '~/lib/market'

type ChapterNavProps = {
    payload: ChapterPayload
}

export function ChapterNav({ payload }: ChapterNavProps) {
    const { story, prev, next } = payload
    return (
        <nav className="flex items-center justify-between gap-2" aria-label={t('reader.toc')}>
            {prev
                ? (
                        <Button asChild variant="outline">
                            <Link to={paths.chapter(story.slug, prev)} prefetch="intent"><ChevronLeft className="size-4" />{t('reader.prev')}</Link>
                        </Button>
                    )
                : <span />}
            <Button asChild variant="ghost" size="icon" aria-label={t('reader.toc')}>
                <Link to={paths.story(story.slug)}><List className="size-5" /></Link>
            </Button>
            {next
                ? (
                        <Button asChild>
                            <Link to={paths.chapter(story.slug, next)} prefetch="render">{t('reader.next')}<ChevronRight className="size-4" /></Link>
                        </Button>
                    )
                : <span />}
        </nav>
    )
}
