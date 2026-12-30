import { api } from '@app/shared/api-client'

/** Asks for a fresh 10-minute link and starts the browser's own download. */
export async function download(path: string): Promise<void> {
  const { url } = await api<{ url: string }>('POST', path)
  window.location.assign(url)
}
