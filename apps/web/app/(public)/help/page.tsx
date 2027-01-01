import type { Metadata } from 'next'
import Link from 'next/link'
import { Document } from '@/components/document'
import { contactAddress } from '@/lib/contact'

export const metadata: Metadata = { title: 'Help' }

export default function Page() {
  return <Document title="Help" updated="2027-01-01"
    intro={<p>Can&apos;t find the answer? Write to <a href={`mailto:${contactAddress()}`}>{contactAddress()}</a>.</p>}
    sections={[
      ['link', "Why can't I paste a Wattpad link?", <p key="1">We never open Wattpad. Copy the text of your chapters, or save them as a document, and add them yourself. The link field in the story details is only a note for you.</p>],
      ['write', 'How do I start a new story?', <p key="1">Press &quot;Start writing&quot;. An empty page opens and saves by itself. You can name the story and the chapter later.</p>],
      ['publish', 'Who can read my story?', <p key="1">Only you, until you publish it on the Publish page of the story. Then anyone can read it without an account. Later changes to the chapters stay private until you publish them. Taking a story down removes it for everyone else.</p>],
      ['add', 'How do I add chapters?', <p key="1">Open the story, go to Chapters, and choose &quot;Paste text&quot; for one chapter or &quot;Upload a file&quot; for several. We read DOCX, TXT and HTML files up to 10 MB. If the file has chapter headings, we suggest how to split it and you can change that before anything is saved.</p>],
      ['format', 'What formatting is kept?', <p key="1">Paragraphs, headings, bold, italic and scene breaks. Images, colors and fonts are left out.</p>],
      ['choose', 'Should I choose EPUB or PDF?', <p key="1">Choose EPUB for a phone, tablet or e-reader, where the text adjusts to the screen. Choose PDF for printing or marking up.</p>],
      ['arabic', 'Does it work with Arabic?', <p key="1">Yes. Set the story language to Arabic. The file then runs from right to left, and the cover is bound on the right.</p>],
      ['expired', 'Where did my file go?', <p key="1">Files are deleted after 30 days. Your story stays, so open Convert and make the file again.</p>],
      ['conflict', 'It says a chapter changed on another device', <p key="1">The same chapter was edited in two places. Compare the two versions and choose which one to keep.</p>],
      ['blocked', 'Why is my story blocked?', <p key="1">Someone reported it and we agreed with the report. The reason is shown on the story. Write to us if you think it is wrong.</p>],
      ['report', 'Someone is using my story', <p key="1">Send us the details with the <Link href="/report">misuse form</Link>. You don&apos;t need an account.</p>],
    ]} />
}
