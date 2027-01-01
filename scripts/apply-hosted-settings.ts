/**
 * Applies the sign-in settings to a hosted Supabase project, so staging and production stay the same.
 * Usage: node --env-file=.env.staging scripts/apply-hosted-settings.ts [--apply]
 * Without --apply it only prints what would change. SETUP.md lists the variables.
 */
import { readFileSync } from 'node:fs'

const need = (name: string) => {
  const v = process.env[name]
  if (!v) { console.error(`Missing environment variable: ${name}`); process.exit(1) }
  return v
}
const origin = new URL(need('APP_ORIGIN')).origin
const code = readFileSync('supabase/templates/code.html', 'utf8')
const smsOn = (process.env.SMS_PROVIDER ?? 'off') !== 'off'
const social = (process.env.SOCIAL_PROVIDERS ?? '').split(',').map((s) => s.trim())

const settings: Record<string, unknown> = {
  site_url: origin,
  uri_allow_list: `${origin}/api/v1/auth/oauth/callback?provider=*`,
  jwt_exp: 3600,
  refresh_token_rotation_enabled: true,
  security_refresh_token_reuse_interval: 10,
  disable_signup: false,
  external_anonymous_users_enabled: false,
  security_manual_linking_enabled: true,
  password_min_length: 15,
  // Supabase refuses this check on its free plan.
  ...(process.env.SUPABASE_PLAN !== 'free' && { password_hibp_enabled: true }),

  external_email_enabled: true,
  mailer_autoconfirm: false,
  mailer_secure_email_change_enabled: false,
  mailer_otp_length: 6,
  mailer_otp_exp: 600,
  smtp_max_frequency: 1,
  ...Object.fromEntries(['confirmation', 'recovery', 'magic_link', 'email_change'].flatMap((t) => [
    [`mailer_templates_${t}_content`, code],
    [`mailer_subjects_${t}`, t === 'recovery' ? 'Your password reset code' : 'Your code'],
  ])),
  smtp_host: process.env.SMTP_HOST || 'smtp.resend.com',
  smtp_port: '465',
  smtp_user: process.env.SMTP_USER || 'resend',
  smtp_pass: need('SMTP_PASSWORD'),
  smtp_admin_email: need('SMTP_FROM'),
  smtp_sender_name: need('SMTP_SENDER_NAME'),

  // Our API applies the limits in PRD 13.1. All calls come from our server, so these must be generous.
  rate_limit_email_sent: 1000,
  rate_limit_sms_sent: 1000,
  rate_limit_otp: 1000,
  rate_limit_verify: 1000,
  rate_limit_token_refresh: 1000,

  mfa_totp_enroll_enabled: true,
  mfa_totp_verify_enabled: true,

  external_phone_enabled: smsOn,
  ...(smsOn && {
    sms_autoconfirm: false, sms_otp_length: 6, sms_otp_exp: 600, sms_max_frequency: 1,
    // Supabase wants a provider chosen even though the hook below sends every text.
    sms_provider: 'twilio', sms_twilio_account_sid: 'unused', sms_twilio_auth_token: 'unused', sms_twilio_message_service_sid: 'unused',
    hook_send_sms_enabled: true,
    hook_send_sms_uri: `${origin}/api/hooks/send-sms`,
    hook_send_sms_secrets: need('SMS_HOOK_SECRET'),
  }),
  external_facebook_enabled: social.includes('facebook'),
  ...(social.includes('facebook') && {
    external_facebook_client_id: need('FACEBOOK_APP_ID'), external_facebook_secret: need('FACEBOOK_APP_SECRET'), external_facebook_email_optional: true,
  }),
  external_apple_enabled: social.includes('apple'),
  ...(social.includes('apple') && { external_apple_client_id: need('APPLE_CLIENT_ID'), external_apple_secret: need('APPLE_WEB_SECRET') }),
}

const url = `https://api.supabase.com/v1/projects/${need('SUPABASE_PROJECT_REF')}/config/auth`
const headers = { authorization: `Bearer ${need('SUPABASE_ACCESS_TOKEN')}`, 'content-type': 'application/json' }
const call = async (init: RequestInit = {}) => {
  const res = await fetch(url, { ...init, headers, signal: AbortSignal.timeout(30_000) })
  if (!res.ok) { console.error(`Supabase answered ${res.status}: ${(await res.text()).slice(0, 500)}`); process.exit(1) }
  return (await res.json()) as Record<string, unknown>
}
const now = await call()
const secret = /pass|secret|token/
const changes = Object.keys(settings).filter((k) => String(now[k]) !== String(settings[k]))
for (const k of changes) console.log(secret.test(k) || k.includes('content') ? `${k}: will be set` : `${k}: ${String(now[k])} -> ${String(settings[k])}`)
if (!process.argv.includes('--apply')) console.log(`\n${changes.length} settings differ. Run again with --apply to change them.`)
else { await call({ method: 'PATCH', body: JSON.stringify(settings) }); console.log(`\nApplied to ${origin}.`) }
