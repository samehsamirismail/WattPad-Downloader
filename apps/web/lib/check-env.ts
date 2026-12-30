import { EnvError, webEnv } from '@app/core/env'

try {
  webEnv()
} catch (e) {
  process.stderr.write(`${e instanceof EnvError ? e.message : 'Could not read the environment'}\n`)
  process.exit(1)
}
