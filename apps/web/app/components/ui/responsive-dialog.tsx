import type { ReactNode } from 'react'
import { useScreen } from '~/lib/use-screen'
import { cn } from '~/lib/utils'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './dialog'
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from './drawer'

type ResponsiveDialogProps = {
    open: boolean
    onOpenChange: (open: boolean) => void
    title: string
    description?: string
    closeLabel?: string
    className?: string
    children: ReactNode
}

/**
 * Modal on desktop/tablet, bottom drawer on phones (Wiiscale ResponsiveDialog pattern).
 * The same children render in both, so callers never branch on screen size.
 */
export function ResponsiveDialog({ open, onOpenChange, title, description, closeLabel, className, children }: ResponsiveDialogProps) {
    const { isMobile } = useScreen()

    if (isMobile) {
        return (
            <Drawer open={open} onOpenChange={onOpenChange}>
                <DrawerContent>
                    <DrawerTitle>{title}</DrawerTitle>
                    <DrawerDescription className={cn(!description && 'sr-only')}>{description ?? title}</DrawerDescription>
                    <div className={cn('mt-3 overflow-y-auto px-5', className)}>{children}</div>
                </DrawerContent>
            </Drawer>
        )
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent closeLabel={closeLabel}>
                <DialogTitle>{title}</DialogTitle>
                <DialogDescription className={cn(!description && 'sr-only')}>{description ?? title}</DialogDescription>
                <div className={cn('mt-4', className)}>{children}</div>
            </DialogContent>
        </Dialog>
    )
}
