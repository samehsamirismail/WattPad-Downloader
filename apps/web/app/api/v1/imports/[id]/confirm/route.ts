import { z } from 'zod'
import { ImportConfirm } from '@app/shared/schemas'
import { confirmImport } from '@app/core/imports'
import { idFrom, json, readJson, userRoute } from '@/lib/route'

export const POST = userRoute('/imports/:id/confirm', async (ctx) =>
  json(z.object({ added: z.number() }), await confirmImport(ctx.user, idFrom(ctx), await readJson(ctx.req, ImportConfirm)), 201))
