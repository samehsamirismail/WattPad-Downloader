'use client'
import { useQueryClient } from '@tanstack/react-query'
import { usePathname } from 'next/navigation'
import { useEffect, useRef } from 'react'
import { api, ApiError } from '@app/shared/api-client'
import type { Conversion } from '@app/shared/schemas'
import { useToast } from './ui/overlay.tsx'

const KEY = 'watched-conversions'
interface Watched { id: string; storyId: string }
const read = (): Watched[] => { try { return JSON.parse(sessionStorage.getItem(KEY) ?? '[]') as Watched[] } catch { return [] } }
const write = (list: Watched[]) => sessionStorage.setItem(KEY, JSON.stringify(list))
export const watchConversion = (c: Watched) => write([...read().filter((w) => w.id !== c.id), { id: c.id, storyId: c.storyId }])

export const unwatchConversion = (id: string) => write(read().filter((w) => w.id !== id))

/** Tells people who moved on to another page that their file is ready (DESIGN 10.2). */
export function ConversionWatcher() {
  const toast = useToast()
  const client = useQueryClient()
  const path = usePathname()
  const here = useRef(path)
  useEffect(() => { here.current = path }, [path])
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.hidden) return
      for (const w of read()) {
        const page = `/stories/${w.storyId}/convert`
        if (here.current === page) continue // that page updates its own rows
        api<Conversion>('GET', `/conversions/${w.id}`).then((c) => {
          if (c.status === 'waiting' || c.status === 'converting') return
          write(read().filter((x) => x.id !== w.id))
          void client.invalidateQueries({ queryKey: ['stories'] })
          toast(c.status === 'ready' ? 'Your file is ready' : "One file couldn't be made", { label: 'View file', href: page })
        }, (e: unknown) => {
          if (e instanceof ApiError && e.code === 'NOT_FOUND') write(read().filter((x) => x.id !== w.id))
        })
      }
    }, 5000)
    return () => clearInterval(timer)
  }, [toast, client])
  return null
}
