import { openDownload } from '@app/core/conversions'
import { userRoute } from '@/lib/route'

const TYPES = { epub: 'application/epub+zip', pdf: 'application/pdf', zip: 'application/zip' }

export const GET = userRoute('/downloads/:token', async ({ user, params }) => {
  const { stream, name, type } = await openDownload(user, params.token ?? '')
  // Old clients read the plain name, and everyone else the encoded one, which can hold Arabic (FR30).
  const plain = name.replace(/[^\x20-\x7e]|["\\%]/g, '_')
  const encoded = encodeURIComponent(name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)
  return new Response(stream, {
    headers: {
      'Content-Type': TYPES[type],
      'Content-Disposition': `attachment; filename="${plain}"; filename*=UTF-8''${encoded}`,
    },
  })
}, { suspended: true })
