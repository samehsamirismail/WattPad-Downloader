'use client'
import { useCallback, useEffect, useState } from 'react'
import { UserQuery, type AdminUser } from '@app/shared/schemas'
import { useForm } from '@/lib/use-form'
import { FormError } from '../form-errors.tsx'
import { Button, Name } from '../ui/basic.tsx'
import { TextField } from '../ui/fields.tsx'
import { useToast } from '../ui/overlay.tsx'
import { PageTitle, When } from '../ui/page.tsx'
import { adminApi } from './idle.tsx'
import { ReasonDialog } from './reason-dialog.tsx'
import ui from '../ui/ui.module.css'

export function Users({ start }: { start: string }) {
  const toast = useToast()
  const [found, setFound] = useState<AdminUser[] | null>(null)
  const [acting, setActing] = useState<AdminUser | null>(null)
  const search = useCallback(async (q: string) =>
    setFound((await adminApi<{ items: AdminUser[] }>('GET', `/admin/users?${new URLSearchParams({ q })}`)).items), [])
  const form = useForm(UserQuery, { q: start }, (v) => search(v.q.trim()))
  useEffect(() => { if (start) void search(start).catch(() => {}) }, [start, search]) // eslint-disable-line react-hooks/set-state-in-effect
  const suspend = acting?.status !== 'suspended'
  return (
    <div className="stack">
      <PageTitle>Users</PageTitle>
      <form className="stack w-form" noValidate onSubmit={(e) => void form.submit(e)}>
        <TextField label="Find a user" type="search" help="Full email, mobile number with country code, or user ID" {...form.text('q')} />
        <FormError form={form} /><div><Button submit look="primary" busy={form.busy && 'Searching'}>Search</Button></div>
      </form>
      <div role="status">{found?.length === 0 && 'No user matches.'}</div>
      {found && found.length > 0 && <table className={ui.table}>
        <thead><tr><th scope="col">Name</th><th scope="col">Contact</th><th scope="col">Role</th><th scope="col">Status</th><th scope="col">Created</th><th scope="col">Action</th></tr></thead>
        <tbody>{found.map((u) => <tr key={u.id}>
          <td data-label="Name"><Name>{u.displayName || 'No name'}</Name></td><td data-label="Contact"><bdi>{u.email ?? u.phone ?? 'None'}</bdi></td>
          <td data-label="Role">{u.role}</td><td data-label="Status">{u.status}{u.statusReason && `: ${u.statusReason}`}</td><td data-label="Created"><When at={u.createdAt} /></td>
          <td data-label="Action">{u.role !== 'admin' && u.status !== 'deleting' && <Button onClick={() => setActing(u)}>{u.status === 'suspended' ? 'Restore' : 'Suspend'}</Button>}</td>
        </tr>)}</tbody>
      </table>}
      {acting && <ReasonDialog title={suspend ? 'Suspend this user?' : 'Restore this user?'} confirm={suspend ? 'Suspend' : 'Restore'} destructive={suspend} onClose={() => setActing(null)}
        onConfirm={async (reason) => {
          await adminApi('POST', `/admin/users/${acting.id}/status`, { status: suspend ? 'suspended' : 'active', reason })
          toast(suspend ? 'User suspended' : 'User restored'); await search(acting.id); setActing(null)
        }}>{suspend ? "They can sign in only to see the notice, request their data or delete the account." : 'They can use their stories again.'}</ReasonDialog>}
    </div>
  )
}
