'use client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { ToastProvider } from './ui/overlay.tsx'

export function Providers({ children }: { children: ReactNode }) {
  // The API client already retries reads.
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 10_000 } } }))
  return <QueryClientProvider client={client}><ToastProvider>{children}</ToastProvider></QueryClientProvider>
}
