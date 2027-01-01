import type { Metadata } from 'next'
import Link from 'next/link'
import { PRODUCT_NAME, WORDING } from '@app/shared/limits'
import { Document } from '@/components/document'
import { contactAddress } from '@/lib/contact'

export const metadata: Metadata = { title: 'Terms' }

// Raise WORDING.terms.version in packages/shared/src/limits.ts whenever this text changes.
export default function Page() {
  return <Document title="Terms" updated={WORDING.terms.version} draft sections={[
    ['service', 'What the service does', <p key="1">{PRODUCT_NAME} lets you write stories or add chapters that you paste or upload, turn them into EPUB or PDF files, and publish stories that you wrote. It does not fetch stories from Wattpad or any other website. It is independent and is not affiliated with or endorsed by Wattpad.</p>],
    ['who', 'Who can use it', <p key="1">You must be 18 or older. Keep your sign-in details to yourself and tell us if someone else has used your account.</p>],
    ['rights', 'What you may add and publish', <><p key="1">You may add a story only if you wrote it, or if you have the author&apos;s permission to make a copy in this form. We ask you to confirm this for each story and we keep a record of your answer.</p><p>You keep all rights to your work. You allow us to store and process it only to provide the service to you.</p></>],
    ['publish', 'Publishing', <><p key="1">You may publish a story only if you wrote it. Anyone can then read it on this website, with its title, author name, cover and description. You allow us to show it to them for as long as it is published.</p><p>You can take a story down at any time. We can&apos;t remove copies that a reader made while it was public.</p></>],
    ['misuse', 'Misuse', <><p key="1">Do not add other people&apos;s work without permission, harmful files, or anything the law forbids. Do not try to reach other people&apos;s accounts or overload the service.</p><p>If someone reports your story, we may open it to check the report. If the claim is right we block the story, and we may suspend the account. Use the <Link href="/report">misuse form</Link> to report your own work.</p></>],
    ['files', 'Files and limits', <p key="1">Files you make stay available for 30 days, and you can make them again after that. A story can hold 200 chapters and 500,000 words. We limit how many files you can make in an hour and in a day, so the service works for everyone.</p>],
    ['end', 'Ending your account', <p key="1">You can <Link href="/delete-account">delete your account</Link> at any time. Request a copy of your work first if you want to keep it.</p>],
    ['liability', 'Changes and responsibility', <p key="1">Keep your own copy of your stories. We may change these terms and will ask you to accept a new version when the change matters. Governing law and limits of liability are to be set by the legal review.</p>],
    ['contact', 'Contact', <p key="1">Write to <a href={`mailto:${contactAddress()}`}>{contactAddress()}</a>.</p>],
  ]} />
}
