import 'server-only'
import { cache } from 'react'
import { getStory } from '@app/core/stories'
import { orNotFound, pageUser } from './page.ts'

export const loadStory = cache(async (id: string) => {
  const user = await pageUser()
  return orNotFound(id, (x) => getStory(user, x))
})
