import type { MePayload } from '@truyen/shared'
import { formatCoins } from '@truyen/shared'
import { BookMarked, Crown, Gem, Moon, Search, Sun } from 'lucide-react'
import { Form, Link, NavLink } from 'react-router'
import { HeaderLogo } from '~/components/layout/brand-logo'
import { Button } from '~/components/ui/button'
import { t } from '~/lib/i18n'
import { market, paths } from '~/lib/market'
import { toggleTheme } from '~/lib/theme'
import { cn } from '~/lib/utils'

type SiteHeaderProps = {
    me: MePayload | null
}

function Brand() {
    return (
        <Link to={paths.home()} className="flex shrink-0 items-center gap-2 font-serif text-lg font-bold tracking-tight sm:text-xl">
            <HeaderLogo />
        </Link>
    )
}

function ThemeToggle() {
    return (
        <Button variant="ghost" size="icon" onClick={() => toggleTheme()} aria-label="Dark mode" className="hidden text-hero-ink hover:bg-white/10 sm:inline-flex">
            <Moon className="size-4 dark:hidden" aria-hidden="true" />
            <Sun className="hidden size-4 dark:block" aria-hidden="true" />
        </Button>
    )
}

export function SiteHeader({ me }: SiteHeaderProps) {
    const navClass = ({ isActive }: { isActive: boolean }) =>
        cn('rounded-full px-3 py-1.5 text-sm hover:bg-white/10', isActive && 'bg-white/15 font-semibold')
    return (
        <header className="sticky top-0 z-40 bg-hero text-hero-ink shadow-sm">
            <div className="mx-auto flex h-14 max-w-6xl items-center gap-2 px-3 sm:gap-3 sm:px-4">
                <Brand />
                <nav className="ml-2 hidden items-center gap-1 md:flex" aria-label="Main">
                    <NavLink to={paths.rankings()} className={navClass}>{t('nav.rankings')}</NavLink>
                    <NavLink to={paths.genre(market.genres[0]!.slug)} className={navClass}>{t('nav.genres')}</NavLink>
                    <NavLink to={paths.library()} className={navClass}>{t('nav.library')}</NavLink>
                </nav>
                <Form action={paths.search()} method="get" role="search" className="ml-auto hidden flex-1 sm:flex sm:max-w-xs">
                    <label className="relative w-full">
                        <span className="sr-only">{t('nav.searchPlaceholder')}</span>
                        <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-hero-ink/70" aria-hidden="true" />
                        <input
                            name="q"
                            placeholder={t('nav.searchPlaceholder')}
                            className="h-9 w-full rounded-full bg-white/10 pl-9 pr-3 text-sm text-hero-ink placeholder:text-hero-ink/60 focus:bg-white/15"
                        />
                    </label>
                </Form>
                <div className="ml-auto flex items-center gap-1 sm:ml-0">
                    <Link to={paths.search()} className="grid size-9 place-items-center sm:hidden" aria-label={t('nav.searchPlaceholder')}>
                        <Search className="size-5" />
                    </Link>
                    <ThemeToggle />
                    <Link to={paths.membership()} className="hidden items-center gap-1 rounded-full px-3 py-1.5 text-sm hover:bg-white/10 lg:flex">
                        <Crown className="size-4 text-selected" aria-hidden="true" />
                        {t('nav.membership')}
                    </Link>
                    {me
                        ? (
                                <Link to={paths.wallet()} className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-1.5 text-sm font-semibold">
                                    <Gem className="size-4 text-selected" aria-hidden="true" />
                                    {formatCoins(market, me.wallet.total)}
                                </Link>
                            )
                        : (
                                <Button asChild size="sm">
                                    <Link to={paths.signIn()}>{t('nav.signIn')}</Link>
                                </Button>
                            )}
                    <Link to={paths.library()} className="grid size-9 place-items-center md:hidden" aria-label={t('nav.library')}>
                        <BookMarked className="size-5" />
                    </Link>
                </div>
            </div>
        </header>
    )
}
