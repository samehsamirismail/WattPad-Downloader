'use client'
import { useState } from 'react'
import { api } from '@app/shared/api-client'
import { plural } from './ui/basic.tsx'
import { ConfirmDialog } from './ui/overlay.tsx'
import { ErrorNotice } from './ui/page.tsx'

export function DeleteStoryDialog({ story, onClose, onDeleted }: {
  story: { id: string; chapterCount: number }; onClose: () => void; onDeleted: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const run = async () => {
    setBusy(true); setError(null)
    try { await api('DELETE', `/stories/${story.id}`); onDeleted() } catch (e) { setError(e); setBusy(false) }
  }
  return (
    <ConfirmDialog title="Delete this story?" keep="Keep story" confirm="Delete story" busy={busy && 'Deleting story'}
      onClose={onClose} onConfirm={() => void run()} error={<ErrorNotice error={error} />}>
      This deletes its {plural(story.chapterCount, 'chapter')}, cover and files. You can&apos;t undo it.
    </ConfirmDialog>
  )
}
