import 'server-only'
import { cache } from 'react'
import { getPublished } from '@app/core/published'
import { orNotFound } from './page.ts'

export const loadPublished = cache((id: string) => orNotFound(id, getPublished))
