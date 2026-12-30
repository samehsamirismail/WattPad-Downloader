import { FinishAccount } from '@app/shared/schemas'
import { finishAccount } from '@app/core/auth'
import { nextStep, readJson, userRoute } from '@/lib/route'

export const POST = userRoute('/auth/complete', async ({ req, user }) => {
  await readJson(req, FinishAccount)
  await finishAccount(user)
  return nextStep('library')
}, { unfinished: true })
