import type { AppId } from './markets.ts'

export type StoryStatus = 'ongoing' | 'completed'
export type Audience = 'male' | 'female' | 'all'
export type ChapterStatus = 'draft' | 'published'

export type StorySummary = {
    storyId: string
    slug: string
    title: string
    author: string
    synopsis: string
    coverHue: number
    genres: string[]
    tags: string[]
    status: StoryStatus
    audience: Audience
    chapterCount: number
    wordCount: number
    views: number
    rating: number
    ratingCount: number
    aiLabel: string
    heatLevel: number
    updatedAt: number
}

export type StoryDetail = StorySummary & {
    freeChapters: number
    memberIncluded: boolean
    contentWarnings: string[]
    rightsNote: string
}

export type ChapterMeta = {
    chapterNo: number
    title: string
    wordCount: number
    publishedAt: number
    isFree: boolean
}

export type ChapterAccess = 'free' | 'unlocked' | 'member' | 'locked'

export type ChapterPayload = {
    story: Pick<StoryDetail, 'storyId' | 'slug' | 'title' | 'author' | 'chapterCount' | 'aiLabel' | 'coverHue'>
    chapter: ChapterMeta
    access: ChapterAccess
    paragraphs: string[]
    price: number
    prev: number | null
    next: number | null
}

export type HomePayload = {
    featured: StorySummary[]
    latest: StorySummary[]
    completed: StorySummary[]
    ranking: {
        views: StorySummary[]
        rating: StorySummary[]
    }
}

export type Paginated<T> = {
    items: T[]
    page: number
    pageSize: number
    total: number
}

export type StoryQuery = {
    genre?: string
    tag?: string
    status?: StoryStatus
    audience?: Audience
    sort?: 'updated' | 'views' | 'rating' | 'new'
    q?: string
    page?: number
    pageSize?: number
}

export type Wallet = {
    paid: number
    bonus: number
    total: number
}

export type MembershipStatus = 'active' | 'cancelled' | 'expired'

export type Membership = {
    plan: string
    status: MembershipStatus
    currentPeriodEnd: number
}

export type UserRole = 'reader' | 'admin'

export type UserProfile = {
    userId: string
    appId: AppId
    displayName: string
    email: string
    avatarUrl: string
    role: UserRole
    readingSeconds: number
}

export type Realm = {
    level: number
    name: string
    nextName: string | null
    progress: number
}

export type MePayload = {
    user: UserProfile
    wallet: Wallet
    membership: Membership | null
    realm: Realm
}

export type AuthTokens = {
    accessToken: string
    refreshToken: string
    expiresIn: number
    user: UserProfile
}

export type LibraryItem = {
    story: StorySummary
    lastChapterNo: number
    progress: number
    followed: boolean
    updatedAt: number
}

export type CommentItem = {
    commentId: string
    chapterNo: number
    displayName: string
    body: string
    createdAt: number
}

export type UnlockResult = {
    access: ChapterAccess
    wallet: Wallet
}

export type CheckinResult = {
    granted: number
    wallet: Wallet
    nextAt: number
}

export type CheckoutResult = {
    checkoutUrl: string
    sandbox: boolean
}
