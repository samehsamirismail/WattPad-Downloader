'use client'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { api } from '@app/shared/api-client'
import type { ExportView, Me } from '@app/shared/schemas'
import { download } from '@/lib/download'
import { dropAllDrafts } from '@/lib/drafts'
import { canceled, useConfirmIdentity } from './confirm-identity.tsx'
import { Button, Status } from './ui/basic.tsx'
import { ConfirmDialog } from './ui/overlay.tsx'
import { ErrorNotice, When } from './ui/page.tsx'

/** FR35. The copy is a ZIP file that stays available for 30 days. */
export function DataCopy({ label = 'Request a copy' }: { label?: string }) {
  const client = useQueryClient()
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const query = useQuery({
    queryKey: ['export'], queryFn: () => api<ExportView | null>('GET', '/me/export'),
    refetchInterval: (q) => (q.state.data && ['waiting', 'running'].includes(q.state.data.status) ? 5000 : false),
  })
  const copy = query.data
  const act = async (run: () => Promise<unknown>) => {
    if (busy) return
    setBusy(true); setError(null)
    try { await run() } catch (e) { setError(e) } finally { setBusy(false) }
  }
  const request = () => act(async () => client.setQueryData(['export'], await api<ExportView>('POST', '/me/export')))
  const running = copy?.status === 'waiting' || copy?.status === 'running'
  return (
    <div className="stack-tight">
      <p>You get a ZIP file with your account details, stories, chapters and covers. Download it from this page when it is ready.</p>
      {running && <div role="status"><Status is="converting" label="Preparing your copy" /></div>}
      {copy?.status === 'ready' && <>
        <p>Your copy from <When at={copy.createdAt} time /> is ready{copy.expiresAt && <> until <When at={copy.expiresAt} /></>}.</p>
        <div><Button busy={busy && 'Preparing'} onClick={() => void act(() => download('/me/export/download-link'))}>Download your copy</Button></div>
      </>}
      {copy?.status === 'failed' && <p>We couldn&apos;t make your copy. Request it again.</p>}
      <ErrorNotice error={error ?? query.error} />
      {!running && <div><Button look={copy?.status === 'ready' ? 'quiet' : 'secondary'} busy={busy && 'Requesting'} onClick={() => void request()}>
        {copy?.status === 'ready' ? 'Request a new copy' : label}</Button></div>}
    </div>
  )
}

export const DELETION_TERMS = 'Your stories, covers and files leave the live system within 7 days, and our backups within a further 30 days.'

export function DeleteAccount({ me }: { me: Me }) {
  const { guard, dialog } = useConfirmIdentity(me)
  const [asking, setAsking] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const run = async () => {
    setBusy(true); setError(null)
    try {
      await guard(() => api('POST', '/me/delete'))
      dropAllDrafts()
      window.location.assign('/delete-account?done=1')
    } catch (e) {
      if (!canceled(e)) setError(e)
      setBusy(false)
    }
  }
  return <>
    <div><Button look="destructive" onClick={() => setAsking(true)}>Delete account</Button></div>
    {asking && <ConfirmDialog title="Delete your account?" keep="Keep account" confirm="Delete account" busy={busy && 'Deleting account'}
      onClose={() => setAsking(false)} onConfirm={() => void run()} error={<ErrorNotice error={error} />}>
      This deletes your account with every story, cover and file. You are signed out everywhere at once. You can&apos;t undo it.
    </ConfirmDialog>}
    {dialog}
  </>
}
