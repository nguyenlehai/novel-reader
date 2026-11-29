import type { AssetRef } from '~/lib/assets'
import { assetUrl, logoArt } from '~/lib/assets'
import { market } from '~/lib/market'
import { cn } from '~/lib/utils'

type LogoImageProps = {
    asset: AssetRef
    className?: string
    priority?: boolean
}

function LogoImage({ asset, className, priority = false }: LogoImageProps) {
    return (
        <img
            src={assetUrl(asset)}
            alt={market.brand}
            width={asset.w}
            height={asset.h}
            loading={priority ? 'eager' : 'lazy'}
            decoding="async"
            className={cn('h-8 w-auto', className)}
        />
    )
}

/** Code-drawn mark used until the Codex logo lockup is installed. */
function GlyphFallback() {
    return (
        <>
            <span className="grid size-8 place-items-center rounded-full bg-action text-action-ink" aria-hidden="true">
                {market.id === 'vn' ? '仙' : '☾'}
            </span>
            {market.brand}
        </>
    )
}

/** Header logo: always on the hero colour, so it only needs the light-on-dark lockup. */
export function HeaderLogo() {
    const logo = logoArt('on-dark')
    return logo ? <LogoImage asset={logo} priority /> : <GlyphFallback />
}

/** Footer logo: paper background in light mode, dark surface in dark mode. */
export function FooterLogo() {
    const light = logoArt('on-light')
    const dark = logoArt('on-dark')
    if (!light) {
        return <span className="font-serif text-lg font-bold text-ink">{market.brand}</span>
    }
    return (
        <span className="flex">
            <LogoImage asset={light} className={cn(dark && 'dark:hidden')} />
            {dark && <LogoImage asset={dark} className="hidden dark:block" />}
        </span>
    )
}
