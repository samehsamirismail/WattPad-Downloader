import './env.ts'

/** Making a book reads the worker's settings but never connects to anything, so a computer without .env gets stand-ins. */
const standIns = {
  APP_ENV: 'local', APP_ORIGIN: 'http://localhost', DATABASE_URL: 'unused', SUPABASE_URL: 'http://localhost', SUPABASE_SECRET_KEY: 'unused',
  TOKEN_ENCRYPTION_KEY: '0'.repeat(64), OWNER_ALERT_EMAIL: 'owner@local.test', CONTACT_EMAIL: 'help@local.test',
}
for (const [name, value] of Object.entries(standIns)) process.env[name] ??= value
