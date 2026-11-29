import type { ChapterAccess } from '@truyen/shared'
import type { RequestContext } from '../context.ts'
import type { ChapterTarget } from './chapter-view.ts'
import { chapterAccess, chapterPrice } from '@truyen/shared'
import { findMembership, isMembershipActive } from '../repo/memberships.ts'
import { hasUnlock } from '../repo/unlocks.ts'

export type Entitlement = {
    access: ChapterAccess
    price: number
    isMember: boolean
}

/** Server-side access decision: free -> unlocked -> member -> locked, priced from word_count. */
export async function entitlementFor(ctx: RequestContext, userId: string, target: ChapterTarget): Promise<Entitlement> {
    const { story, chapter } = target
    const ref = { appId: ctx.appId, userId, storyId: story.story_id, chapterNo: chapter.chapter_no }
    const [membership, isUnlocked] = await Promise.all([
        findMembership(ctx.db, ctx.appId, userId),
        hasUnlock(ctx.db, ref),
    ])
    const isMember = isMembershipActive(membership, ctx.now)
    const rules = { freeChapters: story.free_chapters, memberIncluded: story.member_included === 1 }
    return {
        access: chapterAccess(rules, chapter.chapter_no, { isMember, isUnlocked }),
        price: chapterPrice(ctx.market, chapter.word_count, isMember),
        isMember,
    }
}
