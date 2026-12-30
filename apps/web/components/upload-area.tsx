'use client'
import { useRef, useState } from 'react'
import { ApiError } from '@app/shared/api-client'
import { Button } from './ui/basic.tsx'
import { FieldError } from './ui/fields.tsx'
import { ErrorNotice } from './ui/page.tsx'
import css from './ui/ui.module.css'

const FILE_ERRORS = new Set(['FILE_TOO_LARGE', 'UNSUPPORTED_TYPE', 'UNREADABLE_FILE', 'NO_TEXT_FOUND'])

/** Types and size limit are visible before the person chooses (DESIGN 6.13). */
export function UploadArea({ accept, rules, maxBytes, errors, send, label = 'Choose file' }: {
  accept: string; rules: string; maxBytes: number; label?: string
  /** Text for the file problems, which differ between chapters and covers. */
  errors: Record<string, string>
  send: (file: File, progress: (share: number) => void, signal: AbortSignal) => Promise<void>
}) {
  const input = useRef<HTMLInputElement>(null)
  const abort = useRef<AbortController | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [share, setShare] = useState(0)
  const [error, setError] = useState<unknown>(null)
  const [over, setOver] = useState(false)

  const start = async (chosen: File | undefined) => {
    if (!chosen) return
    setError(null)
    if (chosen.size > maxBytes) return setError(new ApiError('FILE_TOO_LARGE', ''))
    setFile(chosen); setShare(0)
    abort.current = new AbortController()
    try {
      await send(chosen, setShare, abort.current.signal)
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) setError(e)
    } finally {
      setFile(null)
      if (input.current) input.current.value = ''
    }
  }
  const fileProblem = error instanceof ApiError && FILE_ERRORS.has(error.code) ? errors[error.code] : undefined
  const percent = Math.round(share * 100)
  return (
    <div className="stack-tight">
      <div className={css.drop} data-over={over}
        onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); if (!file) void start(e.dataTransfer.files[0]) }}>
        {file ? <>
          <p><bdi>{file.name}</bdi></p>
          <progress className={css.progress} value={percent} max={100} aria-label={`Uploading ${file.name}`} />
          <div className="bar"><span className="soft">{percent < 100 ? `${percent}%` : 'Reading your file'}</span>
            <Button look="quiet" onClick={() => abort.current?.abort()}>Cancel</Button></div>
        </> : <>
          <p className={css.dropHint}>Drop a file here or choose one</p>
          <Button onClick={() => input.current?.click()}>{label}</Button>
          <p className={css.help}>{rules}</p>
        </>}
        <input ref={input} type="file" hidden accept={accept} onChange={(e) => void start(e.target.files?.[0])} />
      </div>
      <FieldError>{fileProblem}</FieldError>
      {!fileProblem && <ErrorNotice error={error} />}
    </div>
  )
}
