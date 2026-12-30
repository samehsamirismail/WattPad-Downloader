'use client'
import { Button } from './ui/basic.tsx'

/** The digest is the reference number that also appears in the server log. */
export function SectionError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main id="main"><div className="page w-list stack">
      <h1>Something went wrong on our side</h1>
      <p><Button look="primary" onClick={reset}>Try again</Button></p>
      {error.digest && <p className="small soft">Reference: {error.digest}</p>}
    </div></main>
  )
}
