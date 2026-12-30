'use client'
import './global.css'
import { SectionError } from '@/components/section-error'

export default function GlobalError(props: { error: Error & { digest?: string }; reset: () => void }) {
  return <html lang="en"><body><SectionError {...props} /></body></html>
}
