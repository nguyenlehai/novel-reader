import { assetUrl, coverArt } from '~/lib/assets'
import { cn } from '~/lib/utils'

type CoverProps = {
    title: string
    author: string
    hue: number
    slug?: string
    className?: string
    size?: 'sm' | 'md' | 'lg'
    priority?: boolean
}

const TITLE_SIZE = { sm: 'text-[11px]', md: 'text-sm', lg: 'text-lg' } as const

function initials(title: string): string {
    return title
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map(word => word.charAt(0).toUpperCase())
        .join('')
}

/**
 * Story cover. Uses Codex-made art when the registry has it (title stays HTML for SEO and sharp text),
 * otherwise a generated gradient that is unique per story via its hue.
 */
export function Cover({ title, author, hue, slug, className, size = 'md', priority = false }: CoverProps) {
    const art = slug ? coverArt(slug) : null
    const base = `hsl(${hue} 55% 32%)`
    const glow = `hsl(${(hue + 40) % 360} 70% 58%)`
    const deep = `hsl(${(hue + 320) % 360} 60% 16%)`
    return (
        <div
            role="img"
            aria-label={title}
            className={cn('relative aspect-[3/4] overflow-hidden rounded-lg shadow-md', className)}
            style={{ background: `radial-gradient(120% 90% at 20% 10%, ${glow} 0%, ${base} 45%, ${deep} 100%)` }}
        >
            {art
                ? (
                        <img
                            src={assetUrl(art)}
                            alt=""
                            width={art.w}
                            height={art.h}
                            loading={priority ? 'eager' : 'lazy'}
                            decoding="async"
                            fetchPriority={priority ? 'high' : 'auto'}
                            sizes={size === 'sm' ? '56px' : size === 'lg' ? '(max-width: 640px) 176px, 200px' : '160px'}
                            className="absolute inset-0 size-full object-cover"
                        />
                    )
                : (
                        <svg className="absolute inset-0 size-full opacity-25" viewBox="0 0 120 160" aria-hidden="true">
                            <circle cx="96" cy="28" r="18" fill="none" stroke="white" strokeWidth="0.8" />
                            <path d="M0 120 Q30 100 60 118 T120 112 V160 H0 Z" fill="white" opacity="0.35" />
                            <path d="M0 132 Q40 116 70 134 T120 128 V160 H0 Z" fill="white" opacity="0.25" />
                        </svg>
                    )}
            {size === 'sm'
                ? (
                        !art && (
                            <span className="absolute inset-0 grid place-items-center font-serif text-xl font-bold text-white/90" aria-hidden="true">
                                {initials(title)}
                            </span>
                        )
                    )
                : (
                        <div className="absolute inset-x-0 bottom-0 flex flex-col gap-1 bg-gradient-to-t from-black/75 to-transparent p-2.5">
                            <span className={cn('font-serif font-bold leading-tight text-white line-clamp-3', TITLE_SIZE[size])}>
                                {title}
                            </span>
                            <span className="text-[10px] uppercase tracking-wider text-white/80">{author}</span>
                        </div>
                    )}
        </div>
    )
}
