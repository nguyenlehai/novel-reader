import { z } from 'zod'

const slug = z.string().trim().min(1).max(120).regex(/^[a-z0-9-]+$/)
const chapterNo = z.number().int().min(1).max(100_000)

export const googleAuthSchema = z.object({
    idToken: z.string().min(20).max(4096),
})

export const refreshSchema = z.object({
    refreshToken: z.string().min(20).max(512),
})

export const unlockSchema = z.object({
    slug,
    chapterNo,
    method: z.enum(['coins', 'free_pass']),
})

export const libraryUpdateSchema = z.object({
    lastChapterNo: chapterNo,
    progress: z.number().min(0).max(1).optional(),
    followed: z.boolean().optional(),
})

export const readingSchema = z.object({
    seconds: z.number().int().min(1).max(600),
})

export const commentSchema = z.object({
    slug,
    chapterNo,
    body: z.string().trim().min(1).max(1000),
})

export const checkoutSchema = z.object({
    productId: z.string().trim().min(1).max(60),
})

export const adRewardSchema = z.object({
    placement: z.string().trim().min(1).max(60),
})

export const storyQuerySchema = z.object({
    genre: z.string().max(60).optional(),
    tag: z.string().max(60).optional(),
    status: z.enum(['ongoing', 'completed']).optional(),
    audience: z.enum(['male', 'female', 'all']).optional(),
    sort: z.enum(['updated', 'views', 'rating', 'new']).optional(),
    q: z.string().max(100).optional(),
    page: z.coerce.number().int().min(1).max(500).optional(),
    pageSize: z.coerce.number().int().min(1).max(60).optional(),
})

export const adminStorySchema = z.object({
    slug,
    title: z.string().trim().min(1).max(200),
    author: z.string().trim().min(1).max(120),
    synopsis: z.string().trim().max(4000),
    coverHue: z.number().int().min(0).max(359),
    genres: z.array(z.string().max(60)).max(8),
    tags: z.array(z.string().max(60)).max(20),
    status: z.enum(['ongoing', 'completed']),
    audience: z.enum(['male', 'female', 'all']),
    freeChapters: z.number().int().min(0).max(10_000),
    memberIncluded: z.boolean(),
    aiLabel: z.string().trim().max(120),
    heatLevel: z.number().int().min(0).max(5),
    contentWarnings: z.array(z.string().max(60)).max(20),
    rightsNote: z.string().trim().max(1000),
})

export const adminChapterSchema = z.object({
    title: z.string().trim().min(1).max(200),
    body: z.string().min(1).max(400_000),
    status: z.enum(['draft', 'published']),
    reviewedBy: z.string().trim().max(120),
})

export type GoogleAuthInput = z.infer<typeof googleAuthSchema>
export type UnlockInput = z.infer<typeof unlockSchema>
export type LibraryUpdateInput = z.infer<typeof libraryUpdateSchema>
export type CommentInput = z.infer<typeof commentSchema>
export type CheckoutInput = z.infer<typeof checkoutSchema>
export type AdminStoryInput = z.infer<typeof adminStorySchema>
export type AdminChapterInput = z.infer<typeof adminChapterSchema>
