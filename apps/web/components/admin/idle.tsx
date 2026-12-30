'use client'
import { usePathname } from 'next/navigation'
import { useEffect, useState } from 'react'
import { api } from '@app/shared/api-client'
import { Button } from '../ui/basic.tsx'
import { Dialog, DialogActions } from '../ui/overlay.tsx'

const LIMIT = 30 * 60_000
const WARNING = 2 * 60_000
let last = 0
/** Admin requests go through here, so the page knows when the server last saw activity. */
export async function adminApi<T>(...args: Parameters<typeof api>): Promise<T> {
  const result = await api<T>(...args)
  last = Date.now()
  return result
}

/** Admin sessions end after 30 minutes without activity (SEC3). This warns 2 minutes before. */
export function IdleDialog() {
  const path = usePathname()
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  useEffect(() => { last = Date.now() }, [path])
  useEffect(() => {
    const timer = setInterval(() => {
      const idle = Date.now() - last
      if (idle > LIMIT) window.location.assign('/admin-verify')
      else setOpen(idle > LIMIT - WARNING)
    }, 5000)
    return () => clearInterval(timer)
  }, [])
  if (!open) return null
  const stay = async () => {
    setBusy(true)
    try { await adminApi('GET', '/admin/failures'); setOpen(false) } catch { window.location.assign('/admin-verify') } finally { setBusy(false) }
  }
  return <Dialog title="Are you still here?" onClose={() => void stay()}>
    <p>Admin pages close after 30 minutes without activity. Yours closes in less than 2 minutes.</p>
    <DialogActions><Button look="primary" autoFocus busy={busy && 'One moment'} onClick={() => void stay()}>Stay signed in</Button></DialogActions>
  </Dialog>
}
