import { ActivityItem } from '@app/shared/schemas'
import { listActivity } from '@app/core/admin'
import { adminRoute, list } from '@/lib/route'

export const GET = adminRoute('/admin/activity', async ({ user }) => list(ActivityItem, await listActivity(user)))
