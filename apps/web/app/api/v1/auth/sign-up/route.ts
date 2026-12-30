import { SignUp } from '@app/shared/schemas'
import { signUp } from '@app/core/auth'
import { nextStep, publicRoute, readJson } from '@/lib/route'

export const POST = publicRoute('/auth/sign-up', async ({ req, visitor }) => {
  const { email, password } = await readJson(req, SignUp)
  return nextStep(await signUp(email, password, visitor))
})
