'use client'
import { useState } from 'react'
import { api, ApiError } from '@app/shared/api-client'
import { draftKeys, dropAllDrafts } from '@/lib/drafts'
import { Button } from './ui/basic.tsx'
import { ConfirmDialog, useToast } from './ui/overlay.tsx'
import { messageFor } from './ui/page.tsx'

/** Signs out, after a warning when chapters on this device were never saved (ARCHITECTURE 4.3). */
export function useSignOut() {
  const toast = useToast()
  const [asking, setAsking] = useState<(() => Promise<void>) | null>(null)
  const [busy, setBusy] = useState(false)
  const run = async (end: () => Promise<unknown>) => {
    setBusy(true)
    try {
      await end().catch((e: unknown) => { if (!(e instanceof ApiError && e.code === 'SIGN_IN_REQUIRED')) throw e })
      dropAllDrafts()
      window.location.assign('/sign-in') // a full load, so nothing stays in memory
    } catch (e) {
      toast(messageFor(e).text)
      setBusy(false)
    }
  }
  const signOut = (end: () => Promise<unknown>) => {
    if (draftKeys().length) setAsking(() => () => run(end))
    else void run(end)
  }
  const dialog = asking && (
    <ConfirmDialog title="Sign out with unsaved text?" keep="Stay signed in" confirm="Sign out" busy={busy && 'Signing out'}
      onClose={() => setAsking(null)} onConfirm={() => void asking()}>
      Some chapter text on this device has not been saved yet. Signing out deletes it.
    </ConfirmDialog>
  )
  return { signOut, busy, dialog }
}

export function SignOutButton({ look }: { look?: 'secondary' }) {
  const { signOut, busy, dialog } = useSignOut()
  const end = () => signOut(() => api('POST', '/auth/sign-out'))
  return <>{look ? <Button busy={busy && 'Signing out'} onClick={end}>Sign out</Button> : <button type="button" onClick={end}>Sign out</button>}{dialog}</>
}
