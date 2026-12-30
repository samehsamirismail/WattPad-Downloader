'use client'
import { useRouter } from 'next/navigation'
import { useState, type ReactNode } from 'react'
import { api } from '@app/shared/api-client'
import { PasswordUpdate, ProfileUpdate, type Me, type SessionItem } from '@app/shared/schemas'
import { useForm } from '@/lib/use-form'
import { canceled, useConfirmIdentity, type Guard } from './confirm-identity.tsx'
import { ContactForm } from './contact-form.tsx'
import { FormError } from './form-errors.tsx'
import { PASSWORD_HELP } from './sign-in-flow.tsx'
import { useSignOut } from './sign-out.tsx'
import { SOCIAL_NAME, type Social } from './social-buttons.tsx'
import { Button, cx, Notice } from './ui/basic.tsx'
import { PasswordField, TextField } from './ui/fields.tsx'
import { ConfirmDialog, Dialog, DialogActions, useToast } from './ui/overlay.tsx'
import { ErrorNotice, PageTitle, When } from './ui/page.tsx'
import { DataCopy, DeleteAccount, DELETION_TERMS } from './your-data.tsx'
import ui from './ui/ui.module.css'

type Provider = Me['methods'][number]['provider']
const METHOD_NAME: Record<Provider, string> = { email: 'Email and password', facebook: 'Facebook', apple: 'Apple', phone: 'Mobile number' }
const PROBLEMS: Record<string, string> = {
  taken: 'That account is already used to sign in to a different account here.',
  provider: "That service isn't responding, so nothing was added. Try again later.",
}

interface Props {
  me: Me; sessions: SessionItem[]; options: { social: Social[]; sms: boolean; countries: string[] }
  problem?: string | undefined; added?: boolean
}

/** S10: one page with sections. */
export function Account({ me, sessions, options, problem, added }: Props) {
  const { guard, dialog } = useConfirmIdentity(me)
  return (
    <div className="stack-loose">
      <div className="stack"><PageTitle>Account</PageTitle>
        {problem && PROBLEMS[problem] && <Notice tone="danger">{PROBLEMS[problem]}</Notice>}
        {added && <Notice tone="success">You can now sign in with that method too.</Notice>}
      </div>
      <Section title="Profile"><Profile me={me} /><Contacts {...{ me, options, guard }} /></Section>
      <Section title="Sign-in methods"><Methods {...{ me, options, guard }} /></Section>
      <Section title="Devices"><Devices sessions={sessions} /></Section>
      <Section title="Your data"><DataCopy /></Section>
      <Section title="Delete account"><p>{DELETION_TERMS}</p><DeleteAccount me={me} /></Section>
      {dialog}
    </div>
  )
}
const Section = ({ title, children }: { title: string; children: ReactNode }) => <section className="stack"><h2>{title}</h2>{children}</section>

function Profile({ me }: { me: Me }) {
  const router = useRouter()
  const toast = useToast()
  const form = useForm(ProfileUpdate, { displayName: me.displayName }, async (v) => { await api('PATCH', '/me', v); toast('Name saved'); router.refresh() })
  return (
    <form className="stack w-form" noValidate onSubmit={(e) => void form.submit(e)}>
      <TextField label="Display name" optional help="New stories start with this as the author name." dir="auto" autoComplete="name" max={100} {...form.text('displayName')} />
      <FormError form={form} />
      <div><Button submit busy={form.busy && 'Saving'}>Save name</Button></div>
    </form>
  )
}

function Row({ name, detail, children }: { name: string; detail: ReactNode; children?: ReactNode }) {
  return <li className={cx(ui.row, ui.noLead)}><div className={ui.rowMain}><strong>{name}</strong><span className={ui.detail}>{detail}</span></div><div className={ui.rowEnd}>{children}</div></li>
}

function Contacts({ me, options, guard }: { me: Me; options: Props['options']; guard: Guard }) {
  const router = useRouter()
  const toast = useToast()
  const [editing, setEditing] = useState<'email' | 'phone' | null>(null)
  const kinds = [['email', 'Email', me.email], ...(options.sms || me.phone ? [['phone', 'Mobile number', me.phone]] : [])] as ['email' | 'phone', string, string | null][]
  return <>
    <ul className={ui.rows}>{kinds.map(([kind, name, value]) => (
      <Row key={kind} name={name} detail={value ? <bdi>{value}</bdi> : 'Not added'}>
        {(kind === 'email' || options.sms) && <Button aria-label={`${value ? 'Change' : 'Add'} ${name.toLowerCase()}`} onClick={() => setEditing(kind)}>{value ? 'Change' : 'Add'}</Button>}
      </Row>))}
    </ul>
    {editing && <Dialog title={editing === 'email' ? 'Change email' : 'Change mobile number'} onClose={() => setEditing(null)}>
      <p>We send a code to the new {editing === 'email' ? 'email' : 'number'}. The old one works until you enter it.</p>
      <ContactForm kind={editing} countries={options.countries} guard={guard}
        onDone={() => { setEditing(null); toast(editing === 'email' ? 'Email changed' : 'Mobile number changed'); router.refresh() }} />
      <DialogActions><Button onClick={() => setEditing(null)}>Cancel</Button></DialogActions>
    </Dialog>}
  </>
}

function Methods({ me, options, guard }: { me: Me; options: Props['options']; guard: Guard }) {
  const router = useRouter()
  const toast = useToast()
  const [password, setPassword] = useState(false)
  const [phone, setPhone] = useState(false)
  const [removing, setRemoving] = useState<{ id: string; provider: Provider } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<unknown>(null)
  const available: Provider[] = ['email', ...(['apple', 'facebook'] as const).filter((p) => options.social.includes(p)), ...(options.sms ? ['phone' as const] : [])]
  const shown = [...new Set([...available, ...me.methods.map((m) => m.provider)])]
  const act = async (name: string, run: () => Promise<unknown>) => {
    if (busy) return
    setBusy(name); setError(null)
    try { await run() } catch (e) { if (!canceled(e)) setError(e) } finally { setBusy(null) }
  }
  const add = (p: Provider) => {
    if (p === 'email') setPassword(true)
    else if (p === 'phone') setPhone(true)
    else void act(p, async () => window.location.assign((await guard(() => api<{ url: string }>('POST', '/auth/oauth/start', { provider: p, link: true }))).url))
  }
  const remove = () => act('remove', async () => {
    await guard(() => api('DELETE', `/me/methods/${removing!.id}`))
    setRemoving(null); toast('Sign-in method removed'); router.refresh()
  })
  const last = me.methods.length < 2
  return <>
    <ul className={ui.rows}>{shown.map((p) => {
      const method = me.methods.find((m) => m.provider === p)
      return (
        <Row key={p} name={METHOD_NAME[p]} detail={!method ? 'Not added' : last ? 'Add another method before removing this one.' : 'Added'}>
          {p === 'email' && method && <Button onClick={() => setPassword(true)}>Change password</Button>}
          {method ? !last && <Button aria-label={`Remove ${METHOD_NAME[p]}`} onClick={() => { setError(null); setRemoving(method) }}>Remove</Button>
            : <Button aria-label={`Add ${METHOD_NAME[p]}`} disabled={p === 'email' && !me.email} busy={busy === p && `Connecting to ${SOCIAL_NAME[p as Social]}`} onClick={() => add(p)}>Add</Button>}
        </Row>)
    })}</ul>
    {!me.email && <p className="soft">Add an email above before you add a password.</p>}
    {!removing && <ErrorNotice error={error} />}
    {password && <PasswordDialog guard={guard} change={me.methods.some((m) => m.provider === 'email')} onClose={() => setPassword(false)} />}
    {phone && <Dialog title="Add mobile number" onClose={() => setPhone(false)}>
      <ContactForm kind="phone" countries={options.countries} guard={guard} onDone={() => { setPhone(false); toast('Mobile number added'); router.refresh() }} />
      <DialogActions><Button onClick={() => setPhone(false)}>Cancel</Button></DialogActions>
    </Dialog>}
    {removing && <ConfirmDialog title={`Remove ${METHOD_NAME[removing.provider]}?`} keep="Keep it" confirm="Remove" busy={busy === 'remove' && 'Removing'}
      onClose={() => setRemoving(null)} onConfirm={() => void remove()} error={<ErrorNotice error={error} />}>
      You won&apos;t be able to sign in this way any more. Your other methods keep working.
    </ConfirmDialog>}
  </>
}

function PasswordDialog({ change, guard, onClose }: { change: boolean; guard: Guard; onClose: () => void }) {
  const router = useRouter()
  const toast = useToast()
  const form = useForm(PasswordUpdate, { password: '' }, async (v) => {
    try {
      await guard(() => (change ? api('POST', '/auth/password/update', v) : api('POST', '/me/methods', { provider: 'email', ...v })))
    } catch (e) { if (canceled(e)) return; throw e }
    toast(change ? 'Password changed. Other devices were signed out.' : 'Password added')
    onClose(); router.refresh()
  })
  return (
    <Dialog title={change ? 'Change password' : 'Add a password'} onClose={onClose}>
      <form className="stack" noValidate onSubmit={(e) => void form.submit(e)}>
        <PasswordField label="New password" help={PASSWORD_HELP} autoComplete="new-password" autoFocus {...form.text('password')} />
        <FormError form={form} />
        <DialogActions><Button onClick={onClose}>Cancel</Button><Button submit look="primary" busy={form.busy && 'Saving'}>Save password</Button></DialogActions>
      </form>
    </Dialog>
  )
}

function Devices({ sessions }: { sessions: SessionItem[] }) {
  const router = useRouter()
  const toast = useToast()
  const { signOut, busy, dialog } = useSignOut()
  const [ending, setEnding] = useState<string | null>(null)
  const [error, setError] = useState<unknown>(null)
  const end = async (id: string) => {
    if (ending) return
    setEnding(id); setError(null)
    try { await api('DELETE', `/me/sessions/${id}`); toast('Device signed out'); router.refresh() } catch (e) { setError(e) } finally { setEnding(null) }
  }
  return <>
    <ul className={ui.rows}>{sessions.map((s) => (
      <Row key={s.id} name={s.deviceLabel} detail={s.current ? 'This device' : <>Last active <When at={s.lastActiveAt} time /></>}>
        {s.current ? <Button busy={busy && 'Signing out'} onClick={() => signOut(() => api('POST', '/auth/sign-out'))}>Sign out</Button>
          : <Button aria-label={`Sign out ${s.deviceLabel}`} busy={ending === s.id && 'Signing out'} onClick={() => void end(s.id)}>Sign out</Button>}
      </Row>))}
    </ul>
    <ErrorNotice error={error} />
    <div><Button onClick={() => signOut(() => api('DELETE', '/me/sessions'))}>Sign out of all devices</Button></div>
    {dialog}
  </>
}
