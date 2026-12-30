import { Me, ProfileUpdate } from '@app/shared/schemas'
import { getMe, setDisplayName } from '@app/core/account'
import { json, readJson, userRoute } from '@/lib/route'

export const GET = userRoute('/me', async ({ user }) => json(Me, await getMe(user)), { unfinished: true, suspended: true })

export const PATCH = userRoute('/me', async ({ req, user }) =>
  json(Me, await setDisplayName(user, (await readJson(req, ProfileUpdate)).displayName)))
