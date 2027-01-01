import { z } from 'zod'
import { CODE_LENGTH, MAX_CHAPTERS, MIN_PASSWORD } from './limits.ts'

/** One line of text: trimmed, with control characters removed. */
const line = (max: number, min = 1) =>
  z.string().max(max * 4)
    .transform((s) => s.replace(/[\p{Cc}\u2028\u2029]+/gu, ' ').trim())
    .pipe(z.string().min(min, 'Fill in this field.').max(max, `Use ${max} characters or fewer.`))
const paragraph = (max: number, min = 0) =>
   
  z.string().max(max * 4).transform((s) => s.replace(/\r\n/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim())
    .pipe(z.string().min(min, 'Fill in this field.').max(max, `Use ${max} characters or fewer.`))

export const Id = z.uuid()
export const IdParams = z.object({ id: Id })

const email = z.string().trim().toLowerCase().max(320).pipe(z.email('Enter an email like name@example.com.'))
const phone = z.string().transform((s) => s.replace(/[\s()-]/g, ''))
  .pipe(z.string().regex(/^\+[1-9]\d{7,14}$/, 'Enter the number with its country code.'))
const code = z.string().trim().regex(new RegExp(`^\\d{${CODE_LENGTH}}$`), `Enter the ${CODE_LENGTH} digits.`)
const newPassword = z.string().min(MIN_PASSWORD, `Use at least ${MIN_PASSWORD} characters.`)
  .refine((s) => new TextEncoder().encode(s).length <= 72, 'Use a shorter password.') // bcrypt reads 72 bytes
const accepted = (message: string) => z.literal(true, message)

const Consents = {
  ageConfirmed: accepted('Confirm your age to continue.'),
  termsAccepted: accepted('Accept the terms and privacy policy to continue.'),
}
const Contact = z.union([z.object({ email }), z.object({ phone })], 'Enter an email or a mobile number.')

// Sign-in --------------------------------------------------------------------

export const SignUp = z.object({ email, password: newPassword, ...Consents })
export const SignIn = z.object({ email, password: z.string().min(1, 'Enter your password.').max(1000) })
export const SocialProvider = z.enum(['facebook', 'apple'])
export const OAuthStart = z.object({ provider: SocialProvider, link: z.boolean().default(false) })
export const CodeSend = z.discriminatedUnion('purpose', [
  z.object({ purpose: z.literal('sign_up'), email }),
  z.object({ purpose: z.literal('phone'), phone }),
  z.object({ purpose: z.literal('confirm') }),
])
export const CodeVerify = z.discriminatedUnion('purpose', [
  z.object({ purpose: z.literal('sign_up'), email, code, password: newPassword.optional() }),
  z.object({ purpose: z.literal('reset'), email, code }),
  z.object({ purpose: z.literal('phone'), phone, code }),
  z.object({ purpose: z.literal('contact'), contact: Contact, code }),
  z.object({ purpose: z.literal('confirm'), code }),
])
export const ConfirmPassword = z.object({ password: z.string().min(1, 'Enter your password.').max(1000) })
export const PasswordReset = z.object({ email })
export const PasswordUpdate = z.object({ password: newPassword })
export const MfaVerify = z.object({ factorId: Id, code })

// Account --------------------------------------------------------------------

export const FinishAccount = z.object(Consents)
export const ProfileUpdate = z.object({ displayName: line(100, 0) })
export const ContactChange = Contact
export const AddMethod = z.object({ provider: z.literal('email'), password: newPassword })

export const Me = z.object({
  id: Id,
  displayName: z.string(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  role: z.enum(['user', 'admin']),
  status: z.enum(['active', 'suspended', 'deleting']),
  methods: z.array(z.object({ id: Id, provider: z.enum(['email', 'phone', 'facebook', 'apple']) })),
})
export type Me = z.infer<typeof Me>

export const SessionItem = z.object({
  id: Id, deviceLabel: z.string(), lastActiveAt: z.string(), current: z.boolean(),
})
export type SessionItem = z.infer<typeof SessionItem>

export const ExportView = z.object({
  id: Id, status: z.enum(['waiting', 'running', 'ready', 'failed', 'expired']),
  createdAt: z.string(), expiresAt: z.string().nullable(),
})
export type ExportView = z.infer<typeof ExportView>

// Stories --------------------------------------------------------------------

export const Language = z.enum(['en', 'ar'])
export type Language = z.infer<typeof Language>
export const RightsChoice = z.enum(['author', 'permission'])

const referenceUrl = z.string().trim().max(2000).refine((s) => {
  if (s === '') return true
  try { return new URL(s).protocol === 'https:' } catch { return false }
}, 'Enter a full address that starts with https://')

const storyFields = {
  title: line(200),
  authorName: line(200),
  language: Language,
  description: paragraph(5000),
  referenceUrl,
}
export const StoryCreate = z.object({
  ...storyFields,
  description: storyFields.description.default(''),
  referenceUrl: storyFields.referenceUrl.default(''),
  rights: RightsChoice.nullable().default(null),
})
export const StoryUpdate = z.object(storyFields).partial()
/** A story and its first chapter in one step, from a few words or from nothing. */
export const QuickStart = z.object({
  title: line(200, 0).default(''), text: paragraph(20_000).default(''), language: Language.optional(),
})
export type QuickStart = z.input<typeof QuickStart>
export const RightsUpdate = z.object({ choice: RightsChoice })
export const LibraryQuery = z.object({
  q: z.string().trim().max(200).default(''),
  cursor: z.string().max(200).optional(),
})

export const ConversionStatus = z.enum(['waiting', 'converting', 'ready', 'failed', 'expired'])
export type ConversionStatus = z.infer<typeof ConversionStatus>

export const StoryItem = z.object({
  id: Id, title: z.string(), authorName: z.string(), language: Language, coverVersion: z.string().nullable(),
  chapterCount: z.number(), updatedAt: z.string(), blocked: z.boolean(),
  latestFile: ConversionStatus.nullable(), published: z.boolean(),
})
export type StoryItem = z.infer<typeof StoryItem>
export const StoryList = z.object({
  items: z.array(StoryItem), nextCursor: z.string().nullable(), total: z.number(),
})
export type StoryList = z.infer<typeof StoryList>

export const Story = z.object({
  id: Id, title: z.string(), authorName: z.string(), language: Language, description: z.string(),
  referenceUrl: z.string(), coverVersion: z.string().nullable(),
  rights: z.object({ choice: RightsChoice, at: z.string() }).nullable(),
  rightsLocked: z.boolean(),
  blockedReason: z.string().nullable(),
  publishedAt: z.string().nullable(),
  /** True when the chapters differ from the copy that readers see. */
  unpublishedChanges: z.boolean(),
  chapterCount: z.number(), wordCount: z.number(), updatedAt: z.string(),
})
export type Story = z.infer<typeof Story>

// Chapters -------------------------------------------------------------------

export const ChapterCreate = z.object({ title: line(200), html: z.string().max(2_000_000).default('') })
export const ChapterUpdate = z.object({
  title: line(200).optional(), html: z.string().max(2_000_000).optional(), version: z.number().int().positive(),
}).refine((c) => c.title !== undefined || c.html !== undefined, 'Nothing to save.')
export const ChapterOrder = z.object({ ids: z.array(Id).max(MAX_CHAPTERS) })

export const ChapterItem = z.object({
  id: Id, position: z.number(), title: z.string(), wordCount: z.number(), version: z.number(), updatedAt: z.string(),
})
export type ChapterItem = z.infer<typeof ChapterItem>
export const ChapterList = z.object({ items: z.array(ChapterItem), nextCursor: z.null() })
export const Chapter = ChapterItem.extend({ storyId: Id, html: z.string(), removedImages: z.number() })
export type Chapter = z.infer<typeof Chapter>

// Imports --------------------------------------------------------------------

export const ImportProposal = z.object({
  removedImages: z.number(),
  /** The first characters of each block, to choose where to split. */
  blocks: z.array(z.object({ text: z.string(), words: z.number(), heading: z.boolean() })),
  /** `start` includes the heading that gave the chapter its name; `from` does not. `to` is inclusive. */
  chapters: z.array(z.object({ title: z.string(), start: z.number(), from: z.number(), to: z.number() })),
})
export type ImportProposal = z.infer<typeof ImportProposal>
export const ImportView = z.object({
  id: Id, status: z.enum(['waiting', 'running', 'ready', 'failed']),
  errorCode: z.string().nullable(), proposal: ImportProposal.nullable(),
})
export type ImportView = z.infer<typeof ImportView>
const range = z.object({ from: z.number().int().min(0), to: z.number().int().min(0) })
export const ImportConfirm = z.object({
  chapters: z.array(z.object({ title: line(200), parts: z.array(range).min(1).max(2000) })).min(1).max(MAX_CHAPTERS),
})

// Conversions ----------------------------------------------------------------

export const ConversionRequest = z.discriminatedUnion('format', [
  z.object({ format: z.literal('epub') }),
  z.object({
    format: z.literal('pdf'),
    page: z.enum(['A4', 'A5']).default('A4'),
    size: z.enum(['small', 'medium', 'large']).default('medium'),
  }),
])
export type ConversionRequest = z.infer<typeof ConversionRequest>
export const Conversion = z.object({
  id: Id, storyId: Id, options: ConversionRequest, status: ConversionStatus,
  errorCode: z.string().nullable(),
  errorChapter: z.object({ id: Id, title: z.string() }).nullable(),
  fileSize: z.number().nullable(), createdAt: z.string(), expiresAt: z.string().nullable(),
})
export type Conversion = z.infer<typeof Conversion>
export const ConversionList = z.object({ items: z.array(Conversion), nextCursor: z.null() })
export const DownloadLink = z.object({ url: z.string(), expiresAt: z.string() })

// Reports and admin --------------------------------------------------------------

export const ReportCreate = z.object({
  name: line(200), email, description: paragraph(5000, 1),
  goodFaith: accepted('Confirm this statement to send the report.'),
})
export const ReportStatus = z.enum(['new', 'reviewing', 'closed'])
export const Reason = z.object({ reason: paragraph(1000, 1) })
export const ReportQuery = z.object({ status: ReportStatus.optional() })
export const ReportUpdate = z.object({
  status: ReportStatus, decision: paragraph(5000), storyId: Id.nullable(),
}).refine((r) => r.status !== 'closed' || r.decision, { path: ['decision'], message: 'Write the decision before closing.' })
export const FindStory = Reason.extend({ q: line(200) })
export const UserStatus = Reason.extend({ status: z.enum(['active', 'suspended']) })
export const UserQuery = z.object({ q: z.string().trim().min(3, 'Enter a full email, mobile number or user ID.').max(320) })

export const ReportItem = z.object({
  id: Id, reference: z.string(), reporterName: z.string(), status: ReportStatus,
  createdAt: z.string(), storyId: Id.nullable(),
})
export type ReportItem = z.infer<typeof ReportItem>
export const ReportDetail = ReportItem.extend({
  reporterEmail: z.string(), description: z.string(), decision: z.string().nullable(), decidedAt: z.string().nullable(),
  story: z.object({
    id: Id, title: z.string(), ownerId: Id, blockedAt: z.string().nullable(), blockedReason: z.string().nullable(),
  }).nullable(),
})
export type ReportDetail = z.infer<typeof ReportDetail>
export const FoundStory = z.object({ id: Id, title: z.string(), authorName: z.string(), ownerId: Id, createdAt: z.string() })
export type FoundStory = z.infer<typeof FoundStory>
export const OpenedStory = z.object({
  title: z.string(), authorName: z.string(), language: Language, description: z.string(), blockedAt: z.string().nullable(),
  chapters: z.array(z.object({ id: Id, title: z.string(), html: z.string() })),
})
export type OpenedStory = z.infer<typeof OpenedStory>
export const AdminUser = z.object({
  id: Id, displayName: z.string(), email: z.string().nullable(), phone: z.string().nullable(),
  role: z.string(), status: z.string(), statusReason: z.string().nullable(), createdAt: z.string(),
})
export type AdminUser = z.infer<typeof AdminUser>
export const ActivityItem = z.object({
  id: Id, adminId: z.string().nullable(), action: z.string(), targetType: z.string(),
  targetId: z.string().nullable(), reason: z.string(), createdAt: z.string(),
})
export type ActivityItem = z.infer<typeof ActivityItem>
export const FailureItem = z.object({ errorCode: z.string(), lastDay: z.number(), last30Days: z.number() })
export type FailureItem = z.infer<typeof FailureItem>
