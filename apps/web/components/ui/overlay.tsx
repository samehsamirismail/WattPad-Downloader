'use client'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import { EllipsisVertical, X } from 'lucide-react'
import Link from 'next/link'
import { createContext, use, useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Button, IconButton } from './basic.tsx'
import css from './ui.module.css'

/** Mounted while open. The native element holds focus and gives it back to the button that opened it. */
export function Dialog({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const from = document.activeElement as HTMLElement | null
    const dialog = ref.current!
    dialog.showModal()
    return () => { dialog.close(); if (from?.isConnected) from.focus() }
  }, [])
  return (
    <dialog ref={ref} className={css.dialog} aria-labelledby={id} data-wide={wide || undefined}
      onCancel={(e) => { e.preventDefault(); onClose() }}>
      <div className={css.dialogBody}><h2 id={id}>{title}</h2>{children}</div>
    </dialog>
  )
}
export const DialogActions = ({ children }: { children: ReactNode }) => <div className={css.actions}>{children}</div>

export function ConfirmDialog({ title, children, keep, confirm, busy, onClose, onConfirm, error }: {
  title: string; children: ReactNode; keep: string; confirm: string; busy: string | false
  onClose: () => void; onConfirm: () => void; error?: ReactNode
}) {
  return (
    <Dialog title={title} onClose={onClose}>
      <p>{children}</p>{error}
      {/* Focus starts on the safe choice. */}
      <DialogActions><Button autoFocus onClick={onClose}>{keep}</Button><Button look="destructive" busy={busy} onClick={onConfirm}>{confirm}</Button></DialogActions>
    </Dialog>
  )
}

export interface MenuItem { label: string; onSelect?: () => void; href?: string; destructive?: boolean; disabled?: boolean }

export function Menu({ label, items }: { label: string; items: MenuItem[] }) {
  // The chosen action waits until the closing menu has given focus back. Otherwise a slow device moves focus
  // away from the field or dialog that the action has just opened.
  const chosen = useRef<(() => void) | undefined>(undefined)
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild><IconButton label={label}><EllipsisVertical size={20} /></IconButton></DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content className={css.menu} align="end" sideOffset={4} collisionPadding={8}
          onCloseAutoFocus={() => { const run = chosen.current; chosen.current = undefined; if (run) queueMicrotask(run) }}>
          {items.map((item) => (
            <div key={item.label} role="none">
              {item.destructive && <DropdownMenu.Separator className={css.menuLine} />}
              {item.href
                ? <DropdownMenu.Item className={css.menuItem} asChild><Link href={item.href}>{item.label}</Link></DropdownMenu.Item>
                : <DropdownMenu.Item className={css.menuItem} disabled={item.disabled ?? false} data-destructive={item.destructive || undefined}
                    onSelect={() => { chosen.current = item.onSelect }}>{item.label}</DropdownMenu.Item>}
            </div>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}

interface ToastItem { id: number; text: string; action?: { label: string; href: string } | undefined }
const ToastContext = createContext<(text: string, action?: ToastItem['action']) => void>(() => {})
export const useToast = () => use(ToastContext)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const next = useRef(0)
  const show = useCallback((text: string, action?: ToastItem['action']) =>
    setItems((all) => [...all.slice(-2), { id: next.current++, text, action }]), [])
  return (
    <ToastContext value={show}>
      {children}
      <div className={css.toasts} role="status">
        {items.map((t) => <Toast key={t.id} item={t} onDone={() => setItems((all) => all.filter((x) => x.id !== t.id))} />)}
      </div>
    </ToastContext>
  )
}

function Toast({ item, onDone }: { item: ToastItem; onDone: () => void }) {
  const [paused, setPaused] = useState(false)
  const done = useRef(onDone)
  useEffect(() => { done.current = onDone })
  useEffect(() => {
    if (paused) return
    const timer = setTimeout(() => done.current(), 6000)
    return () => clearTimeout(timer)
  }, [paused])
  const pause = { onMouseEnter: () => setPaused(true), onMouseLeave: () => setPaused(false), onFocus: () => setPaused(true), onBlur: () => setPaused(false) }
  return (
    <div className={css.toast} {...pause}>
      <span>{item.text}</span>
      {item.action && <Link href={item.action.href}>{item.action.label}</Link>}
      <IconButton label="Close" onClick={onDone}><X size={20} /></IconButton>
    </div>
  )
}
