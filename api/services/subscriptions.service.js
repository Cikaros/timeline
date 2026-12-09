import { db, preparedStatements } from '../db/index.js'

const MAX_SUBSCRIPTIONS = 20

function normalizeSubscription(row) {
  return {
    ...row,
    enabled: Boolean(row.enabled)
  }
}

/**
 * 获取全部订阅链接
 */
export function getSubscriptions(dependencies = {}) {
  const { prepared, userId } = dependencies
  const statements = prepared || preparedStatements
  const rows = userId
    ? statements.getCalendarSubscriptionsByUser.all(userId)
    : statements.getCalendarSubscriptions.all()
  return rows.map(normalizeSubscription)
}

/**
 * 创建订阅链接
 */
export function createSubscription(name = '手机日历', userId = null, dependencies = {}) {
  const { prepared } = dependencies
  const statements = prepared || preparedStatements

  if (statements.getCalendarSubscriptionCount.get().count >= MAX_SUBSCRIPTIONS) {
    throw new Error('最多只能创建20个订阅链接')
  }

  const now = Date.now()
    const result = statements.insertCalendarSubscription.run(
      name,
      crypto.randomUUID(),
      1,
      userId,
      now,
      now
    )
  const row = statements.getCalendarSubscriptionById.get(result.lastInsertRowid)
  return normalizeSubscription(row)
}

/**
 * 更新订阅链接
 *
 * `userId` 必须由调用方从已验证的会话中取得；更新语句带 `user_id` 条件，
 * 因此只能修改当前账号自己的订阅，避免跨账号越权。
 */
export function updateSubscription(id, updates, userId, dependencies = {}) {
  const { prepared } = dependencies
  const statements = prepared || preparedStatements
  if (!userId) return null

  const row = statements.getCalendarSubscriptionById.get(id)
  if (!row) return null

  const name = updates.name ?? row.name
  const enabled = updates.enabled === undefined ? row.enabled : Number(updates.enabled)
  const result = statements.updateCalendarSubscriptionForUser.run(
    name,
    enabled,
    Date.now(),
    id,
    userId
  )
  if (result.changes === 0) return null
  return normalizeSubscription(statements.getCalendarSubscriptionById.get(id))
}

/**
 * 删除订阅链接
 *
 * 同样按 `user_id` 限定，非本人订阅一律视为不存在。
 */
export function deleteSubscription(id, userId, dependencies = {}) {
  const { prepared } = dependencies
  const statements = prepared || preparedStatements
  if (!userId) return false
  return statements.deleteCalendarSubscriptionForUser.run(id, userId).changes > 0
}

/**
 * 记录订阅访问统计
 */
export function touchSubscription(id, dependencies = {}) {
  const { prepared } = dependencies
  const statements = prepared || preparedStatements
  statements.touchCalendarSubscription.run(Date.now(), id)
}
