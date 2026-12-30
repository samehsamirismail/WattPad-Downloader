import { Bold } from '@tiptap/extension-bold'
import { Document } from '@tiptap/extension-document'
import { HardBreak } from '@tiptap/extension-hard-break'
import { Heading } from '@tiptap/extension-heading'
import { HorizontalRule } from '@tiptap/extension-horizontal-rule'
import { Italic } from '@tiptap/extension-italic'
import { Paragraph } from '@tiptap/extension-paragraph'
import { Text } from '@tiptap/extension-text'
import { Placeholder, UndoRedo } from '@tiptap/extensions'

const autoDirection = { HTMLAttributes: { dir: 'auto' } }

/** The only formatting a chapter can hold (FR13): paragraphs, one heading level, bold, italic, scene breaks. */
export const editorExtensions = [
  Document,
  Text,
  Paragraph.configure(autoDirection),
  // Every pasted heading level becomes our single level.
  Heading.extend({
    parseHTML: () => [1, 2, 3, 4, 5, 6].map((n) => ({ tag: `h${n}`, attrs: { level: 2 } })),
  }).configure({ levels: [2], ...autoDirection }),
  Bold,
  Italic,
  HardBreak,
  HorizontalRule,
  UndoRedo,
  Placeholder.configure({ placeholder: 'Paste or type your chapter here' }),
]

export const countImages = (html: string) => (html.match(/<img\b/gi) ?? []).length

/** Turns lines such as "***" or "* * *" into real scene breaks while pasting. */
export const pasteSceneBreaks = (html: string) =>
  html.replace(/<p\b[^>]*>(?:\s|&nbsp;|<[^>]+>)*(?:[*#~•⁂_-](?:\s|&nbsp;)*){3,}(?:<[^>]+>|\s)*<\/p>/gi, '<hr>')
