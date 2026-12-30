import { FailureItem } from '@app/shared/schemas'
import { listFailures } from '@app/core/admin'
import { adminRoute, list } from '@/lib/route'

export const GET = adminRoute('/admin/failures', async ({ user }) => list(FailureItem, await listFailures(user)))
