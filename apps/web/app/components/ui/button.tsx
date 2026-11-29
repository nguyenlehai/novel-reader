import type { VariantProps } from 'class-variance-authority'
import type { ComponentProps } from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva } from 'class-variance-authority'
import { cn } from '~/lib/utils'

const buttonVariants = cva(
    'inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-colors disabled:pointer-events-none disabled:opacity-50 whitespace-nowrap',
    {
        variants: {
            variant: {
                primary: 'bg-action text-action-ink hover:brightness-110 shadow-sm',
                hero: 'bg-hero text-hero-ink hover:brightness-110',
                outline: 'border border-border bg-surface text-ink hover:bg-surface-2',
                ghost: 'text-ink hover:bg-surface-2',
                soft: 'bg-selected/30 text-ink hover:bg-selected/50',
            },
            size: {
                sm: 'h-8 px-3 text-sm',
                md: 'h-10 px-5 text-sm',
                lg: 'h-12 px-6 text-base',
                icon: 'size-10',
            },
        },
        defaultVariants: { variant: 'primary', size: 'md' },
    },
)

type ButtonProps = ComponentProps<'button'> & VariantProps<typeof buttonVariants> & { asChild?: boolean }

export function Button({ className, variant, size, asChild = false, ...props }: ButtonProps) {
    const Component = asChild ? Slot : 'button'
    return <Component className={cn(buttonVariants({ variant, size }), className)} {...props} />
}
