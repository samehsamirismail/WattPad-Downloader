import { ApiError, toApiError } from '@app/shared/api-client'

/** Sends one file and reports real progress, which fetch cannot do. */
export function upload<T>(method: 'POST' | 'PUT', path: string, file: File, onProgress: (share: number) => void, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open(method, `/api/v1${path}`)
    xhr.responseType = 'json'
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(e.loaded / e.total) }
    xhr.onload = () => (xhr.status < 400 ? resolve(xhr.response as T) : reject(toApiError(xhr.response)))
    xhr.onerror = () => reject(new ApiError('UNAVAILABLE', 'Network error'))
    xhr.onabort = () => reject(new DOMException('Canceled', 'AbortError'))
    signal.addEventListener('abort', () => xhr.abort(), { once: true })
    const form = new FormData()
    form.append('file', file)
    xhr.send(form)
  })
}
