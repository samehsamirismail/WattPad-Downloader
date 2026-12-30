import 'server-only'
import { sharedEnv } from '@app/core/env'

/** Shown wherever the PRD asks for a contact address. */
export const contactAddress = () => sharedEnv().CONTACT_EMAIL
