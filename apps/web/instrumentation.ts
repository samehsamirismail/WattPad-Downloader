/** Runs once when the server starts. A missing setting stops it before it takes a request (SEC2). */
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') await import('./lib/check-env.ts')
}
