import { SignIn } from '@app/shared/schemas'
import { signIn } from '@app/core/auth'
import { nextStep, publicRoute, readJson } from '@/lib/route'

export const POST = publicRoute('/auth/sign-in', async ({ req, client, visitor }) => {
  const { email, password } = await readJson(req, SignIn)
  return nextStep(await signIn(client, email, password, visitor))
})
