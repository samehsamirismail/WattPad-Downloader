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

/** The same book and ribbon as icon.svg. */
const Mark = () => (
  <svg className={css.mark} viewBox="0 0 32 32" width={28} height={28} aria-hidden>
    <path className={css.markCloth} d="M8 2h16a4 4 0 0 1 4 4v20a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V6a4 4 0 0 1 4-4z" />
    <path className={css.markRibbon} d="M16 2h7v15l-3.5-3.5L16 17z" />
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
