import 'server-only'
import { webEnv } from '@app/core/env'
import { smsEnabled } from '@app/core/sms'

export const signInOptions = () => ({ social: webEnv().SOCIAL_PROVIDERS, sms: smsEnabled(), countries: webEnv().SMS_COUNTRIES })
