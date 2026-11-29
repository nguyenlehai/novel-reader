import type { ComponentProps } from 'react'
import { Drawer as DrawerPrimitive } from 'vaul'
import { cn } from '~/lib/utils'

export const Drawer = DrawerPrimitive.Root
export const DrawerTrigger = DrawerPrimitive.Trigger
export const DrawerClose = DrawerPrimitive.Close

/** Bottom sheet used below the tablet breakpoint: drag handle, 85dvh cap, safe-area padding. */
export function DrawerContent({ className, children, ...props }: ComponentProps<typeof DrawerPrimitive.Content>) {
    return (
        <DrawerPrimitive.Portal>
            <DrawerPrimitive.Overlay className="fixed inset-0 z-50 bg-black/60" />
            <DrawerPrimitive.Content
                className={cn(
                    'fixed inset-x-0 bottom-0 z-50 flex max-h-[85dvh] flex-col rounded-t-2xl border-t border-border bg-surface text-ink',
                    'pb-[max(1rem,env(safe-area-inset-bottom))] outline-none',
                    className,
                )}
                {...props}
            >
                <div className="mx-auto mb-2 mt-3 h-1.5 w-16 shrink-0 rounded-full bg-border" aria-hidden="true" />
                {children}
            </DrawerPrimitive.Content>
        </DrawerPrimitive.Portal>
    )
}

export function DrawerTitle({ className, ...props }: ComponentProps<typeof DrawerPrimitive.Title>) {
    return <DrawerPrimitive.Title className={cn('px-5 font-serif text-lg font-bold', className)} {...props} />
}

export function DrawerDescription({ className, ...props }: ComponentProps<typeof DrawerPrimitive.Description>) {
    return <DrawerPrimitive.Description className={cn('px-5 text-sm text-muted', className)} {...props} />
}
