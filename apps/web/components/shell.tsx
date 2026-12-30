import Link from 'next/link'
import type { ReactNode } from 'react'
import { PRODUCT_NAME } from '@app/shared/limits'
import type { CurrentUser } from '@app/core/guard'
import { NavLink } from './nav-link.tsx'
import { SignOutButton } from './sign-out.tsx'
import { cx } from './ui/basic.tsx'
import css from './shell.module.css'

export function Header({ user, bare }: { user?: CurrentUser | null; bare?: boolean }) {
  return (
    <header className={css.header}>
      <div className={css.headerIn}>
        <Link className={css.name} href={user && !bare ? '/library' : '/'}>{PRODUCT_NAME}</Link>
        <nav className={css.nav} aria-label="Main">
          {bare ? <SignOutButton /> : user ? <>
            {user.role === 'admin' && <NavLink href="/admin/reports">Admin</NavLink>}
            <NavLink href="/library">Library</NavLink>
            <NavLink href="/account">Account</NavLink>
          </> : <>
            <NavLink href="/sign-in">Sign in</NavLink>
            <NavLink href="/sign-up">Create account</NavLink>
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
