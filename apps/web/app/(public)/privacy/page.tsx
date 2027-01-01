import type { Metadata } from 'next'
import Link from 'next/link'
import { WORDING } from '@app/shared/limits'
import { Document } from '@/components/document'
import { contactAddress } from '@/lib/contact'

export const metadata: Metadata = { title: 'Privacy' }

// Raise WORDING.privacy.version in packages/shared/src/limits.ts whenever this text changes.
export default function Page() {
  return <Document title="Privacy" updated={WORDING.privacy.version} draft sections={[
    ['what', 'What we store', <ul key="1">
      <li>Your display name, and the email or mobile number you verified</li>
      <li>The ways you sign in. Passwords are stored only as a hash. We do not keep Facebook or Apple access tokens unless account deletion needs one, and then it is encrypted.</li>
      <li>Your devices, with their type and last active time</li>
      <li>The versions of the terms and age statement you accepted, and when</li>
      <li>Your stories, chapters, covers, rights confirmations and the files you make</li>
      <li>Reports of misuse, with the name and email of the person who sent them</li>
    </ul>],
    ['why', 'Why we use it', <p key="1">We use this data to sign you in, make your files, answer reports and keep the service secure. We never use your stories for advertising, analytics or AI training, and we do not sell your data.</p>],
    ['who', 'Who can see it', <><p key="1">Only you can open your files and the stories you have not published. Anyone can read a story you publish, with its title, author name, cover and description. We don&apos;t show your email or mobile number with it. An administrator can open an unpublished story only from an open misuse report and after writing a reason, and every such view is logged.</p>
      <p>These companies process data for us: Supabase (accounts, database and files), Render (the website and file making), Resend (email), Amazon Web Services (encrypted backups), and Facebook or Apple if you sign in with them. An SMS company will be added here if sign-in by text message is switched on.</p></>],
    ['where', 'Where it is kept', <p key="1">The planned location for the database, files and website is Frankfurt, Germany. This section must be confirmed before the service opens.</p>],
    ['long', 'How long we keep it', <ul key="1">
      <li>Stories, chapters and covers: until you delete them</li><li>Files you make and copies of your data: 30 days</li>
      <li>Uploaded documents: deleted once their text is imported, or after 24 hours</li><li>Sign-in codes: 10 minutes</li>
      <li>Security logs: 90 days</li><li>Misuse reports and the administrators&apos; activity log: 12 months, also after an account is deleted</li>
      <li>Deleted accounts: gone from the live system within 7 days and from backups within a further 30 days</li>
    </ul>],
    ['cookies', 'Cookies', <p key="1">We use only the cookies needed to keep you signed in. Text you have not saved yet is kept in your browser until it reaches us or you sign out.</p>],
    ['rights', 'Your choices', <p key="1">You can change your details, request a copy of your data and delete your account in <Link href="/account">account settings</Link>, or <Link href="/delete-account">delete your account here</Link>.</p>],
    ['contact', 'Contact', <p key="1">Write to <a href={`mailto:${contactAddress()}`}>{contactAddress()}</a>.</p>],
  ]} />
}
