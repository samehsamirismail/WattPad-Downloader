import { BookOpen, LibraryBig, ShieldCheck, UserRound, type LucideIcon } from 'lucide-react'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { PRODUCT_NAME } from '@app/shared/limits'
import type { CurrentUser } from '@app/core/guard'
import { NavLink } from './nav-link.tsx'
import { SignOutButton } from './sign-out.tsx'
import { cx } from './ui/basic.tsx'
import { WriteButton } from './write.tsx'
import css from './shell.module.css'

const Tab = ({ href, icon: Icon, children }: { href: string; icon: LucideIcon; children: ReactNode }) =>
  <NavLink href={href}><Icon size={22} strokeWidth={1.75} aria-hidden />{children}</NavLink>

/** The same awning and open book as icon.svg. */
const Mark = () => (
  <svg className={css.mark} viewBox="0 0 32 32" width={28} height={28} aria-hidden>
    <rect className={css.markCloth} width="32" height="32" rx="7" />
    <path className={css.markPaper} d="M7 5h18v6H7zM9.4 5h4.4v6.4a2.2 2.2 0 0 1-4.4 0zM18.2 5h4.4v6.4a2.2 2.2 0 0 1-4.4 0zM15.25 18.6C12.6 17 9 16.6 5.5 17v9c3.5-.4 7.1 0 9.75 1.6zM16.75 18.6C19.4 17 23 16.6 26.5 17v9c-3.5-.4-7.1 0-9.75 1.6z" />
    <path className={css.markRibbon} d="M5 5h4.4v6.4a2.2 2.2 0 0 1-4.4 0zM13.8 5h4.4v6.4a2.2 2.2 0 0 1-4.4 0zM22.6 5h4.4v6.4a2.2 2.2 0 0 1-4.4 0z" />
  </svg>
)

/** On a phone, the links of a signed-in person move to a bar at the bottom, where a thumb reaches them. */
export function Header({ user, bare }: { user?: CurrentUser | null; bare?: boolean }) {
  return (
    <header className={css.header}>
      <div className={css.headerIn}>
        <Link className={css.name} href={user && !bare ? '/library' : '/'}><Mark />{PRODUCT_NAME}</Link>
        <nav className={cx(css.nav, user && !bare && css.tabbar)} data-tabbar={user && !bare ? '' : undefined} aria-label="Main">
          {bare ? <SignOutButton /> : user ? <>
            {user.role === 'admin' && <Tab href="/admin/reports" icon={ShieldCheck}>Admin</Tab>}
            <Tab href="/read" icon={BookOpen}>Read</Tab>
            <WriteButton nav className={css.write!} />
            <Tab href="/library" icon={LibraryBig}>Library</Tab>
            <Tab href="/account" icon={UserRound}>Account</Tab>
          </> : <>
            <NavLink href="/read">Read</NavLink>
            <NavLink href="/sign-in">Sign in</NavLink>
            <span className={css.join}><NavLink href="/sign-up">Create account</NavLink></span>
          </>}
        </nav>
      </div>
    </header>
  )
}

export const Footer = () => (
  <footer className={css.footer}>
    <div className={cx('page w-wide', css.footerIn)}>
      <nav aria-label="Footer"><ul>
        {[['/terms', 'Terms'], ['/privacy', 'Privacy'], ['/help', 'Help'], ['/report', 'Report misuse'], ['/delete-account', 'Delete account']]
          .map(([href, label]) => <li key={href}><Link href={href!}>{label}</Link></li>)}
      </ul></nav>
      <p className="soft">{PRODUCT_NAME} is an independent product. It is not affiliated with or endorsed by Wattpad.</p>
    </div>
  </footer>
)

export const Main = ({ children, width }: { children: ReactNode; width: 'form' | 'reading' | 'list' | 'wide' }) =>
  <main id="main"><div className={`page w-${width}`}>{children}</div></main>

export { css as shellCss }
