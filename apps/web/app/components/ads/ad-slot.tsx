import type { RootLoaderData } from '~/root'
import { useEffect, useRef } from 'react'
import { useRouteLoaderData } from 'react-router'

type AdSlotProps = {
    slot: string
    label?: string
}

type AdsWindow = Window & { adsbygoogle?: unknown[] }

/**
 * Static display ad between content blocks. Never rendered inside chapter text, never for
 * paying readers, and nothing at all when no AdSense client is configured.
 */
export function AdSlot({ slot, label = 'Quảng cáo · Advertisement' }: AdSlotProps) {
    const root = useRouteLoaderData<RootLoaderData>('root')
    const pushed = useRef(false)
    const client = root?.env.adsenseClient ?? ''
    const hidden = !client || root?.isPaying

    useEffect(() => {
        if (hidden || pushed.current) {
            return
        }
        pushed.current = true
        try {
            // AdSense's loader swaps this array for its own queue object, so the
            // documented push() contract must be used instead of reassigning it.
            const adsWindow = window as AdsWindow
            adsWindow.adsbygoogle = adsWindow.adsbygoogle ?? []
            adsWindow.adsbygoogle.push({})
        }
        catch (error: unknown) {
            console.warn('adsense push failed', error)
        }
    }, [hidden])

    if (hidden) {
        return null
    }
    return (
        <aside className="my-6 flex flex-col items-center gap-1" aria-label={label}>
            <span className="text-[10px] uppercase tracking-widest text-muted">{label}</span>
            <ins
                className="adsbygoogle block min-h-[100px] w-full"
                data-ad-client={client}
                data-ad-slot={slot}
                data-ad-format="auto"
                data-full-width-responsive="true"
            />
        </aside>
    )
}
