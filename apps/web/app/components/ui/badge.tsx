import type { ComponentProps } from 'react'
import { cn } from '~/lib/utils'

type BadgeTone = 'default' | 'hero' | 'action' | 'lock' | 'muted'

const TONES: Record<BadgeTone, string> = {
    default: 'bg-surface-2 text-ink',
    hero: 'bg-hero text-hero-ink',
    action: 'bg-action text-action-ink',
    lock: 'bg-selected/40 text-lock',
    muted: 'bg-transparent text-muted border border-border',
}

type BadgeProps = ComponentProps<'span'> & { tone?: BadgeTone }

export function Badge({ className, tone = 'default', ...props }: BadgeProps) {
    return (
        <span
            className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium', TONES[tone], className)}
            {...props}
        />
    )
}
