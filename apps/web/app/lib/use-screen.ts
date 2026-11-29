import { useEffect, useState } from 'react'

/** Same tablet breakpoint as the Wiiscale design system: below it, overlays become bottom drawers. */
export const TABLET_MIN_WIDTH = 810

export type Screen = {
    isMobile: boolean
}

/** SSR renders desktop; the first client effect corrects it before any overlay is opened. */
export function useScreen(): Screen {
    const [isMobile, setIsMobile] = useState(false)

    useEffect(() => {
        const query = window.matchMedia(`(min-width: ${TABLET_MIN_WIDTH}px)`)
        const update = () => setIsMobile(!query.matches)
        update()
        query.addEventListener('change', update)
        return () => query.removeEventListener('change', update)
    }, [])

    return { isMobile }
}
