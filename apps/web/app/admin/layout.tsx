import type { ReactNode } from 'react'
import { IdleDialog } from '@/components/admin/idle'
import { Header } from '@/components/shell'
import { NavLink } from '@/components/nav-link'
import { pageAdmin } from '@/lib/page'
import css from '@/components/admin/admin.module.css'

// Each page checks again, because a layout does not run on every navigation.
export default async function AdminLayout({ children }: { children: ReactNode }) {
  const user = await pageAdmin()
  return <><Header user={user} />
    <nav className={css.nav} aria-label="Admin"><NavLink href="/admin/reports">Reports</NavLink><NavLink href="/admin/users">Users</NavLink><NavLink href="/admin/activity">Activity</NavLink></nav>
    {children}<IdleDialog /></>
}
