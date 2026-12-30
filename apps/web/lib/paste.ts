import { pasteSceneBreaks } from '@app/shared/editor'

/**
 * Google Docs and Word mark bold and italic with style attributes. The content security policy blocks those
 * while the browser reads pasted HTML, so turn them into tags first. The server does the same for uploads.
 */
export function readPasted(html: string): string {
  const doc = new DOMParser().parseFromString(html.replace(/<[^>]+>/g, (tag) => tag.replace(/\sstyle\s*=/gi, ' data-style=')), 'text/html')
  for (const el of doc.querySelectorAll('[data-style]')) {
    const style = el.getAttribute('data-style') ?? ''
    el.removeAttribute('data-style')
    const wrap = (tag: string) => {
      const inner = doc.createElement(tag)
      inner.append(...el.childNodes)
      el.append(inner)
    }
    if (el.tagName === 'B' && /font-weight\s*:\s*(normal|400)/i.test(style)) el.replaceWith(...el.childNodes)
    else if (el.tagName === 'SPAN') {
      if (/font-weight\s*:\s*(bold|[6-9]00)/i.test(style)) wrap('strong')
      if (/font-style\s*:\s*italic/i.test(style)) wrap('em')
    }
  }
  return pasteSceneBreaks(doc.body.innerHTML)
}
