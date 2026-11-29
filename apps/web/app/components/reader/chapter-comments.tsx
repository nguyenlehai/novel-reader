import type { CommentItem } from '@truyen/shared'
import { useEffect, useRef } from 'react'
import { Link, useFetcher, useLocation } from 'react-router'
import { Button } from '~/components/ui/button'
import { formatDate } from '~/lib/i18n'
import { market, paths } from '~/lib/market'

type ChapterCommentsProps = {
    comments: CommentItem[]
    signedIn: boolean
    apiEnabled: boolean
}

const COPY = market.id === 'vn'
    ? { title: 'Bình luận chương', placeholder: 'Cảm nghĩ của đạo hữu về chương này…', send: 'Gửi', signIn: 'Đăng nhập để bình luận', empty: 'Chưa có bình luận. Hãy là người đầu tiên!' }
    : { title: 'Chapter comments', placeholder: 'What did you think of this chapter?', send: 'Post', signIn: 'Sign in to comment', empty: 'No comments yet. Be the first!' }

export function ChapterComments({ comments, signedIn, apiEnabled }: ChapterCommentsProps) {
    const fetcher = useFetcher<{ ok: boolean, message?: string }>()
    const formRef = useRef<HTMLFormElement>(null)
    const location = useLocation()

    useEffect(() => {
        if (fetcher.state === 'idle' && fetcher.data?.ok) {
            formRef.current?.reset()
        }
    }, [fetcher.state, fetcher.data])

    if (!apiEnabled) {
        return null
    }
    return (
        <section className="flex flex-col gap-4" aria-labelledby="comments-title">
            <h2 id="comments-title" className="font-serif text-lg font-bold">{COPY.title}</h2>
            {signedIn
                ? (
                        <fetcher.Form ref={formRef} method="post" className="flex flex-col gap-2">
                            <input type="hidden" name="intent" value="comment" />
                            <label>
                                <span className="sr-only">{COPY.placeholder}</span>
                                <textarea name="body" required maxLength={1000} rows={3} placeholder={COPY.placeholder} className="w-full rounded-xl border border-border bg-surface p-3 text-sm" />
                            </label>
                            <Button type="submit" size="sm" className="self-end" disabled={fetcher.state !== 'idle'}>{COPY.send}</Button>
                            {fetcher.data && !fetcher.data.ok && <p role="alert" className="text-sm text-action">{fetcher.data.message}</p>}
                        </fetcher.Form>
                    )
                : <Link to={paths.signIn(location.pathname)} className="text-sm text-action underline">{COPY.signIn}</Link>}
            {comments.length === 0
                ? <p className="text-sm text-muted">{COPY.empty}</p>
                : (
                        <ul className="flex flex-col gap-3">
                            {comments.map(comment => (
                                <li key={comment.commentId} className="rounded-xl bg-surface-2/60 p-3 text-sm">
                                    <p className="mb-1 text-xs text-muted"><span className="font-semibold text-ink">{comment.displayName}</span> · {formatDate(comment.createdAt)}</p>
                                    <p className="whitespace-pre-line">{comment.body}</p>
                                </li>
                            ))}
                        </ul>
                    )}
        </section>
    )
}
