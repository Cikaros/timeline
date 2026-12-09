import { describe, expect, test } from 'bun:test'
import { Database } from 'bun:sqlite'
import { deleteSubscription, updateSubscription } from './subscriptions.service.js'

function createTestDb() {
  const database = new Database(':memory:')
  database.run(`CREATE TABLE calendar_subscriptions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    token TEXT NOT NULL UNIQUE,
    enabled INTEGER NOT NULL DEFAULT 1,
    access_count INTEGER NOT NULL DEFAULT 0,
    last_accessed_at INTEGER,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    user_id INTEGER
  )`)

  const prepared = {
    getCalendarSubscriptionById: database.prepare(
      'SELECT id, name, token, enabled, access_count, last_accessed_at, created_at, updated_at FROM calendar_subscriptions WHERE id = ?'
    ),
    updateCalendarSubscriptionForUser: database.prepare(
      'UPDATE calendar_subscriptions SET name = ?, enabled = ?, updated_at = ? WHERE id = ? AND user_id = ?'
    ),
    deleteCalendarSubscriptionForUser: database.prepare(
      'DELETE FROM calendar_subscriptions WHERE id = ? AND user_id = ?'
    )
  }

  return { database, prepared }
}

function insertSubscription(database, name, userId) {
  return Number(
    database
      .prepare(
        'INSERT INTO calendar_subscriptions (name, token, enabled, created_at, updated_at, user_id) VALUES (?, ?, 1, 0, 0, ?)'
      )
      .run(name, `token-${name}`, userId).lastInsertRowid
  )
}

describe('subscription ownership', () => {
  test('only the owning account can update or delete a subscription', () => {
    const { database, prepared } = createTestDb()
    const ownerSubscription = insertSubscription(database, 'owner-sub', 1)
    const otherSubscription = insertSubscription(database, 'other-sub', 2)

    expect(
      updateSubscription(otherSubscription, { name: 'hijacked' }, 1, { prepared })
    ).toBeNull()
    expect(
      database.prepare('SELECT name FROM calendar_subscriptions WHERE id = ?').get(otherSubscription).name
    ).toBe('other-sub')

    expect(deleteSubscription(otherSubscription, 1, { prepared })).toBe(false)
    expect(
      database.prepare('SELECT COUNT(*) AS count FROM calendar_subscriptions WHERE id = ?').get(otherSubscription).count
    ).toBe(1)

    expect(updateSubscription(ownerSubscription, { name: 'renamed' }, 1, { prepared }).name).toBe('renamed')
    expect(deleteSubscription(ownerSubscription, 1, { prepared })).toBe(true)
    expect(
      database.prepare('SELECT COUNT(*) AS count FROM calendar_subscriptions WHERE id = ?').get(ownerSubscription).count
    ).toBe(0)
  })

  test('rejects missing user id instead of allowing unscoped access', () => {
    const { database, prepared } = createTestDb()
    const id = insertSubscription(database, 'solo', 1)

    expect(updateSubscription(id, { name: 'x' }, null, { prepared })).toBeNull()
    expect(deleteSubscription(id, null, { prepared })).toBe(false)
  })
})