import { Link } from 'react-router'
import { FooterLogo } from '~/components/layout/brand-logo'
import { t } from '~/lib/i18n'
import { market, paths } from '~/lib/market'

export function SiteFooter() {
    const year = new Date().getFullYear()
    return (
        <footer className="mt-16 border-t border-border bg-surface-2/60">
            <div className="mx-auto grid max-w-6xl gap-6 px-4 py-10 text-sm text-muted sm:grid-cols-3">
                <div className="flex flex-col gap-2">
                    <FooterLogo />
                    <p>{market.tagline}</p>
                    <p className="text-xs">{t('common.aiNotice')}</p>
                </div>
                <nav className="flex flex-col gap-2" aria-label="Genres">
                    {market.genres.slice(0, 6).map(genre => (
                        <Link key={genre.slug} to={paths.genre(genre.slug)} className="hover:text-action">
                            {genre.name}
                        </Link>
                    ))}
                </nav>
                <nav className="flex flex-col gap-2" aria-label="Legal">
                    <Link to={paths.terms()} className="hover:text-action">
                        {market.id === 'vn' ? 'Điều khoản & chính sách ví' : 'Terms & coin policy'}
                    </Link>
                    <Link to={paths.aiPolicy()} className="hover:text-action">
                        {market.id === 'vn' ? 'Chính sách nội dung AI' : 'AI content policy'}
                    </Link>
                    <Link to={paths.membership()} className="hover:text-action">{t('nav.membership')}</Link>
                    <span className="text-xs">© {year} {market.brand}</span>
                </nav>
            </div>
        </footer>
    )
}
