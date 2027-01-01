'use client'
import { Copy } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { api, ApiError } from '@app/shared/api-client'
import { MAX_COVER_BYTES } from '@app/shared/limits'
import { StoryCreate, type Language, type Story } from '@app/shared/schemas'
import { upload } from '@/lib/upload'
import { useForm } from '@/lib/use-form'
import { DeleteStoryDialog } from './delete-story.tsx'
import { FormError, FormSummary } from './form-errors.tsx'
import { RightsField, type Rights } from './rights.tsx'
import { Button, Cover, coverSrc, Notice } from './ui/basic.tsx'
import { RadioGroup, TextArea, TextField } from './ui/fields.tsx'
import { Dialog, DialogActions, useToast } from './ui/overlay.tsx'
import { UploadArea } from './upload-area.tsx'
import css from './story.module.css'

const COVER_ERRORS = {
  FILE_TOO_LARGE: 'This image is larger than 5 MB. Choose a smaller one.',
  UNSUPPORTED_TYPE: "We can't read this type of file. Use JPEG or PNG.",
  UNREADABLE_FILE: "We couldn't open this file. Save a new copy and try that one.",
}

/** S6, for a new story and for an existing one. */
export function DetailsForm({ story, displayName = '' }: { story?: Story; displayName?: string }) {
  const router = useRouter()
  const toast = useToast()
  const [deleting, setDeleting] = useState(false)
  // A cover chosen for a story that does not exist yet waits here until the story is saved.
  const [cover, setCover] = useState<{ file: File; url: string } | null>(null)
  const saved = useRef(false)
  const initial = {
    title: story?.title ?? '', authorName: story?.authorName ?? displayName, language: (story?.language ?? 'en') as Language,
    description: story?.description ?? '', referenceUrl: story?.referenceUrl ?? '', rights: (story?.rights?.choice ?? null) as Rights | null,
  }
  const form = useForm(StoryCreate, initial, async (v) => {
    const { rights, ...fields } = v
    if (story) {
      await api('PATCH', `/stories/${story.id}`, fields)
      if (rights && rights !== story.rights?.choice) await api('PUT', `/stories/${story.id}/rights`, { choice: rights })
      saved.current = true
      if (story.chapterCount) { toast('Story saved'); router.refresh() } else router.push(`/stories/${story.id}/chapters`)
      return
    }
    const made = await api<Story>('POST', '/stories', v)
    saved.current = true
    if (cover) {
      await upload('PUT', `/stories/${made.id}/cover`, cover.file, () => {}, new AbortController().signal)
        .catch(() => toast("The story is saved, but the cover isn't. Add it again in Details."))
    }
    router.push(`/stories/${made.id}/chapters`)
  })
  const v = form.values
  const dirty = JSON.stringify(v) !== JSON.stringify(initial) || Boolean(cover)
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty && !saved.current) e.preventDefault() }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  return (
    <div className="stack-loose">
      <form className={css.form} noValidate onSubmit={(e) => { saved.current = false; void form.submit(e) }}>
        <FormSummary form={form} />
        <TextField label="Title" dir="auto" max={200} {...form.text('title')} />
        <TextField label="Author name" dir="auto" max={200} {...form.text('authorName')} />
        <RadioGroup look="segments" legend="Story language" name="language" value={v.language}
          options={[{ value: 'en', label: 'English' }, { value: 'ar', label: 'Arabic' }]} onChange={(l) => form.set('language', l)} />
        {story && story.chapterCount > 0 && v.language !== story.language && (
          <Notice tone="info">Your chapters will be laid out {v.language === 'ar' ? 'right to left' : 'left to right'} once you save.</Notice>
        )}
        <TextArea label="Description" optional dir="auto" max={5000} {...form.text('description')} />
        <CoverField story={story} title={v.title} author={v.authorName} language={v.language} chosen={cover} onChoose={setCover} />
        <div className="stack-tight">
          <TextField label="Wattpad link" optional type="url" inputMode="url" help="For your own reference. We never open it." {...form.text('referenceUrl')} />
          {story?.referenceUrl && <div className="bar"><span className={css.link}>{story.referenceUrl}</span>
            <Button look="quiet" onClick={() => void navigator.clipboard.writeText(story.referenceUrl).then(() => toast('Link copied'))}><Copy size={20} aria-hidden />Copy link</Button></div>}
        </div>
        <RightsField value={v.rights} saved={story} onChange={(r) => form.set('rights', r)} id={form.idOf('rights')} error={form.fields.rights} />
        <FormError form={form} />
        <Button submit look="primary" className={css.formButton!} busy={form.busy && 'Saving'}>{story?.chapterCount ? 'Save details' : 'Save and add chapters'}</Button>
      </form>
      {story && <div className="stack-tight"><h2>Delete story</h2>
        <p>Deletes the story with its chapters, cover and files.</p>
        <div><Button onClick={() => setDeleting(true)}>Delete story</Button></div>
        {deleting && <DeleteStoryDialog story={story} onClose={() => setDeleting(false)}
          onDeleted={() => { saved.current = true; toast('Story deleted'); router.push('/library') }} />}</div>}
    </div>
  )
}

function CoverField({ story, title, author, language, chosen, onChoose }: {
  story: Story | undefined; title: string; author: string; language: Language
  chosen: { file: File; url: string } | null; onChoose: (c: { file: File; url: string } | null) => void
}) {
  const router = useRouter()
  const toast = useToast()
  const [preview, setPreview] = useState<{ file: File; url: string } | null>(null)
  const src = chosen?.url ?? (story ? coverSrc(story) : null)
  const remove = async () => {
    if (chosen) return onChoose(null)
    try { await api('DELETE', `/stories/${story!.id}/cover`); router.refresh() } catch { toast("We couldn't remove the cover. Try again.") }
  }
  return (
    <div className="stack-tight" role="group" aria-label="Cover">
      <span className={css.label}>Cover <span className="soft">(optional)</span></span>
      <div className={css.coverField}>
        <Cover storyId={story?.id} size="medium" title={title || 'Title'} author={author || 'Author'} language={language} src={src} />
        <div className="stack-tight">
          <UploadArea label="Choose image" accept=".jpg,.jpeg,.png,image/jpeg,image/png" rules="JPEG or PNG, up to 5 MB" maxBytes={MAX_COVER_BYTES} errors={COVER_ERRORS}
            send={async (file) => {
              const url = URL.createObjectURL(file)
              await checkImage(url)
              setPreview({ file, url })
            }} />
          {src ? <div><Button look="quiet" onClick={() => void remove()}>Remove cover</Button></div>
            : <p className="small soft">Without an image, the file gets this plain cover.</p>}
        </div>
      </div>
      {preview && <CropDialog preview={preview} {...{ title, author, language }} onClose={() => setPreview(null)}
        onUse={async () => {
          if (story) {
            await upload('PUT', `/stories/${story.id}/cover`, preview.file, () => {}, new AbortController().signal)
            router.refresh()
          } else onChoose(preview)
          setPreview(null)
        }} />}
    </div>
  )
}

async function checkImage(url: string): Promise<void> {
  const image = new Image()
  image.src = url
  await image.decode().catch(() => { throw new ApiError('UNREADABLE_FILE', '') })
}

/** Shows how the image will be cropped before anything is saved. */
function CropDialog({ preview, title, author, language, onClose, onUse }: {
  preview: { url: string }; title: string; author: string; language: Language; onClose: () => void; onUse: () => Promise<void>
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const use = async () => {
    setBusy(true)
    try { await onUse() } catch (e) {
      const code = (e as { code?: keyof typeof COVER_ERRORS }).code
      setError((code && COVER_ERRORS[code]) ?? "We couldn't save the cover. Try again.")
      setBusy(false)
    }
  }
  return (
    <Dialog title="Use this cover?" onClose={onClose}>
      <p>Covers are 2:3, so the image is cropped from the center.</p>
      <div className={css.crop}><Cover size="large" {...{ title, author, language }} src={preview.url} /></div>
      {error && <Notice tone="danger">{error}</Notice>}
      <DialogActions><Button onClick={onClose}>Cancel</Button><Button look="primary" busy={busy && 'Saving cover'} onClick={() => void use()}>Use cover</Button></DialogActions>
    </Dialog>
  )
}
