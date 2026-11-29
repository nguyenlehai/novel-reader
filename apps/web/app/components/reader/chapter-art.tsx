import type { ChapterArtSlot } from '~/lib/assets'
import { assetUrl, chapterArt } from '~/lib/assets'
import { t } from '~/lib/i18n'

type ChapterArtProps = {
    slug: string
    chapterNo: number
    chapterTitle: string
    slot: ChapterArtSlot
}

/**
 * Illustration at a key moment of a chapter (Codex asset, see WEB_TRUYEN/ASSETS). Renders nothing until
 * the image is installed. Full-bleed on phones; the opening image loads eagerly because it sits above the text.
 */
export function ChapterArt({ slug, chapterNo, chapterTitle, slot }: ChapterArtProps) {
    const art = chapterArt(slug, chapterNo, slot)
    if (!art) {
        return null
    }
    const isOpening = slot === 'opening'
    return (
        <figure className="-mx-4 sm:mx-0">
            <img
                src={assetUrl(art)}
                alt={`${t('reader.illustration')}: ${chapterTitle}`}
                width={art.w}
                height={art.h}
                loading={isOpening ? 'eager' : 'lazy'}
                decoding="async"
                className="aspect-[3/2] w-full bg-surface-2 object-cover sm:rounded-xl"
            />
        </figure>
    )
}
