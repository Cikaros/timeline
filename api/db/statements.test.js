import { describe, expect, test } from 'bun:test'
import { Database } from 'bun:sqlite'
import { runMigrations } from './migrations.js'
import { statements } from './statements.js'

function prepareAll(database) {
  return Object.fromEntries(
    Object.entries(statements).map(([name, sql]) => [name, database.prepare(sql)])
  )
}

describe('prepared statements', () => {
  test('CalDAV UID queries return the meeting category', () => {
    const database = new Database(':memory:')
    runMigrations(database)
    const prepared = prepareAll(database)

    prepared.insertMeeting.run('2026-03-01', '旅行', 'uid-travel@timeline', Date.now(), 'travel')

    const byUid = prepared.getCalDavMeetingsByUid.all('uid-travel@timeline')
    expect(byUid).toHaveLength(1)
    expect(byUid[0].category).toBe('travel')

    const byId = prepared.getCalDavMeetingById.get(byUid[0].id)
    expect(byId.category).toBe('travel')
  })
})