'use client'
import { Copy } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { z } from 'zod'
import { api } from '@app/shared/api-client'
import { UNNAMED, UNTITLED, WORDING } from '@app/shared/limits'
import { StoryUpdate, type Story } from '@app/shared/schemas'
import { useForm } from '@/lib/use-form'
import { FormError, FormSummary } from './form-errors.tsx'
import { Button, ButtonLink, Cover, coverSrc, EmptyState, Notice } from './ui/basic.tsx'
import { Checkbox, TextField } from './ui/fields.tsx'
import { ConfirmDialog, useToast } from './ui/overlay.tsx'
import { ErrorNotice, When } from './ui/page.tsx'
import css from './story.module.css'

const Form = StoryUpdate.pick({ title: true, authorName: true }).required()
  .extend({ wrote: z.literal(true, 'Only the person who wrote a story can publish it.') })

/** S17: puts a story where anyone can read it, and takes it down again. */
export function Publish({ story, address }: { story: Story; address: string }) {
  if (story.blockedReason !== null) return <p>A blocked story can&apos;t be read by anyone else.</p>
  if (story.publishedAt) return <Published {...{ story, address }} />
  if (!story.wordCount) {
    return <EmptyState title="Nothing to publish yet" action={<ButtonLink look="primary" href={`/stories/${story.id}/chapters`}>Go to chapters</ButtonLink>}>
      Write or add a chapter first.</EmptyState>
  }
  if (story.rightsLocked && story.rights?.choice === 'permission') {
    return <Notice tone="info" title="This story can't be published here">
      You told us you have the author&apos;s permission to convert it. Only the person who wrote a story can publish it.</Notice>
  }
  return <PublishForm story={story} />
}

function PublishForm({ story }: { story: Story }) {
  const router = useRouter()
  const toast = useToast()
  const initial = {
    title: Object.values<string>(UNTITLED).includes(story.title) ? '' : story.title,
    authorName: story.authorName === UNNAMED ? '' : story.authorName,
    wrote: story.rights?.choice === 'author',
  }
  const form = useForm(Form, initial, async ({ title, authorName }) => {
    if (title !== story.title || authorName !== story.authorName) await api('PATCH', `/stories/${story.id}`, { title, authorName })
    if (story.rights?.choice !== 'author') await api('PUT', `/stories/${story.id}/rights`, { choice: 'author' })
    await api('PUT', `/stories/${story.id}/publication`)
    toast('Story published')
    router.refresh()
  })
  const { title, authorName } = form.values
  return (
    <div className={css.convert}>
      <div className={css.convertCover}><Cover storyId={story.id} size="large" title={title || 'Title'} author={authorName || 'Author'} language={story.language} src={coverSrc(story)} /></div>
      <form className={css.form} noValidate onSubmit={(e) => void form.submit(e)}>
        <p>Anyone can read a published story, without an account. You can take it down whenever you want.</p>
        <FormSummary form={form} />
        <TextField label="Title" dir="auto" max={200} {...form.text('title')} />
        <TextField label="Author name" help="Readers see this name. It can be a pen name." dir="auto" max={200} {...form.text('authorName')} />
        {story.rights?.choice !== 'author' && <Checkbox {...form.box('wrote')}>{WORDING.rights.author}</Checkbox>}
        <FormError form={form} />
        <Button submit look="primary" className={css.formButton!} busy={form.busy && 'Publishing'}>Publish story</Button>
      </form>
    </div>
  )
}

function Published({ story, address }: { story: Story; address: string }) {
  const router = useRouter()
  const toast = useToast()
  const [busy, setBusy] = useState<'publish' | 'remove' | null>(null)
  const [asking, setAsking] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const act = async (what: 'publish' | 'remove') => {
    if (busy) return
    setBusy(what); setError(null)
    try {
      await api(what === 'publish' ? 'PUT' : 'DELETE', `/stories/${story.id}/publication`)
      setAsking(false)
      toast(what === 'publish' ? 'Changes published' : 'Story taken down')
      router.refresh()
    } catch (e) { setError(e) } finally { setBusy(null) }
  }
  return (
    <div className="stack-loose">
      <section className="stack">
        <Notice tone="success" title="Published">Anyone with this address can read it. It went up on <When at={story.publishedAt!} />.</Notice>
        <p className={css.address}>{address}</p>
        <div className="bar">
          <Button onClick={() => void navigator.clipboard.writeText(address).then(() => toast('Link copied'))}><Copy size={20} aria-hidden />Copy link</Button>
          <ButtonLink href={`/read/${story.id}`}>Read it as others see it</ButtonLink>
        </div>
      </section>
      <section className="stack">
        <h2>Changes</h2>
        {!asking && <ErrorNotice error={error} />}
        {story.unpublishedChanges && story.wordCount > 0
          ? <><p>You changed the chapters after publishing. Readers still see the earlier text.</p>
            <div><Button look="primary" busy={busy === 'publish' && 'Publishing'} onClick={() => void act('publish')}>Publish changes</Button></div></>
          : <p>Readers see your latest chapters. What you write from now on stays private until you publish it here. A new title, cover or description shows at once.</p>}
      </section>
      <section className="stack">
        <h2>Take down</h2>
        <p>Nobody else can read the story after this. It stays in your library.</p>
        <div><Button onClick={() => setAsking(true)}>Take down story</Button></div>
      </section>
      {asking && <ConfirmDialog title="Take down this story?" keep="Keep it published" confirm="Take down story" busy={busy === 'remove' && 'Taking it down'}
        onClose={() => setAsking(false)} onConfirm={() => void act('remove')} error={<ErrorNotice error={error} />}>
        Its address stops working for readers. You can publish it again later at the same address.</ConfirmDialog>}
    </div>
  )
}
