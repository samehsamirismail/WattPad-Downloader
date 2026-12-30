import 'server-only'
import { adminClient } from './supabase.ts'

const bucket = () => adminClient().storage.from('private')

export class StorageError extends Error {}

export async function putFile(path: string, body: Buffer | Uint8Array, contentType: string): Promise<void> {
  const { error } = await bucket().upload(path, body, { contentType, upsert: true })
  if (error) throw new StorageError('upload failed')
}

export async function getFile(path: string): Promise<Buffer> {
  const { data, error } = await bucket().download(path)
  if (error) throw new StorageError('download failed')
  return Buffer.from(await data.arrayBuffer())
}

export async function streamFile(path: string): Promise<ReadableStream> {
  const { data, error } = await bucket().download(path).asStream()
  if (error) throw new StorageError('download failed')
  return data
}

export async function removeFiles(paths: string[]): Promise<void> {
  for (let i = 0; i < paths.length; i += 500) {
    const { error } = await bucket().remove(paths.slice(i, i + 500))
    if (error) throw new StorageError('remove failed')
  }
}

async function listFolder(folder: string): Promise<string[]> {
  const found: string[] = []
  for (let offset = 0; ; offset += 100) {
    const { data, error } = await bucket().list(folder, { limit: 100, offset })
    if (error) throw new StorageError('list failed')
    for (const item of data) {
      const path = `${folder}/${item.name}`
      // Folders have no id.
      if (item.id === null) found.push(...(await listFolder(path)))
      else found.push(path)
    }
    if (data.length < 100) return found
  }
}

export const removeFolder = async (folder: string) => removeFiles(await listFolder(folder))

/** Every folder that can hold files for a story, or for a whole user when no story is given. */
export const foldersFor = (userId: string, storyId?: string) =>
  storyId
    ? ['covers', 'sources', 'files'].map((f) => `${f}/${userId}/${storyId}`)
    : ['covers', 'sources', 'files', 'exports'].map((f) => `${f}/${userId}`)
