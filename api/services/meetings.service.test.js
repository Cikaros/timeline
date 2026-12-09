import { describe, expect, test } from 'bun:test'
import { Database } from 'bun:sqlite'
import { statements } from '../db/statements.js'
import {
  insertMeetings,
  updateMeetingNote,
  deleteMeeting,
  isMeetingCategoryConflict
} from './meetings.service.js'

function createTestDb() {
  const database = new Database(':memory:')
  database.run(`CREATE TABLE meetings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date TEXT NOT NULL,
    note TEXT,
    created_at INTEGER NOT NULL DEFAULT 0,
    uid TEXT,
    updated_at INTEGER NOT NULL,
    category TEXT NOT NULL DEFAULT 'meetings',
    UNIQUE(date, category)
  )`)

  const names = ['getMeetingByDate', 'getMeetingById', 'insertMeeting', 'updateMeetingNote', 'deleteMeeting']
  const prepared = Object.fromEntries(names.map(name => [name, database.prepare(statements[name])]))
  return { database, prepared }
}

function seedDay(database) {
  const now = Date.now()
  database.run("INSERT INTO meetings (date, note, updated_at, category) VALUES ('2026-12-05', '见面备注', ?, 'meetings')", [now])
  database.run("INSERT INTO meetings (date, note, updated_at, category) VALUES ('2026-12-05', '旅行备注', ?, 'travel')", [now])
  return database.query('SELECT id, category FROM meetings ORDER BY id').all()
}

describe('updateMeetingNote', () => {
  test('changes the category when the target category is free that day', () => {
    const { database, prepared } = createTestDb()
    const [first] = seedDay(database)

    const changes = updateMeetingNote(first.id, '改成生日', 'birthday', { database, prepared })

    expect(changes).toBe(1)
    const updated = prepared.getMeetingById.get(first.id)
    expect(updated.category).toBe('birthday')
    expect(updated.note).toBe('改成生日')
  })

  test('rejects a category that is already used on the same day', () => {
    const { database, prepared } = createTestDb()
    const [first] = seedDay(database)

    let error = null
    try {
      updateMeetingNote(first.id, '想改成旅行', 'travel', { database, prepared })
    } catch (caught) {
      error = caught
    }

    expect(isMeetingCategoryConflict(error)).toBe(true)
    expect(error.message).toBe('该日期已存在「旅行」记录')
    // 数据库保持原样，没有被 SQLite 约束错误打断成半更新
    const unchanged = prepared.getMeetingById.get(first.id)
    expect(unchanged.category).toBe('meetings')
    expect(unchanged.note).toBe('见面备注')
  })

  test('falls back to the unique constraint error when the pre-check misses a race', () => {
    const { database, prepared } = createTestDb()
    const [first] = seedDay(database)

    const racingPrepared = {
      ...prepared,
      // 模拟并发：预检查不到占用，真正 UPDATE 时才撞上 UNIQUE(date, category)
      getMeetingByDate: database.prepare('SELECT id FROM meetings WHERE 0')
    }

    let error = null
    try {
      updateMeetingNote(first.id, '想改成旅行', 'travel', { database, prepared: racingPrepared })
    } catch (caught) {
      error = caught
    }

    expect(isMeetingCategoryConflict(error)).toBe(true)
    expect(prepared.getMeetingById.get(first.id).category).toBe('meetings')
  })

  test('returns 0 for a missing record', () => {
    const { database, prepared } = createTestDb()

    expect(updateMeetingNote(999, '备注', 'meetings', { database, prepared })).toBe(0)
  })
})

describe('insertMeetings', () => {
  test('skips dates whose category already exists', () => {
    const { database, prepared } = createTestDb()
    seedDay(database)

    const result = insertMeetings('2026-12-05', '新增', 'travel', { database, prepared })

    expect(result.inserted).toEqual([])
    expect(result.skipped).toEqual(['2026-12-05'])
  })
})

describe('deleteMeeting', () => {
  test('deletes by id', () => {
    const { database, prepared } = createTestDb()
    const [first] = seedDay(database)

    expect(deleteMeeting(first.id, { database, prepared })).toBe(1)
    expect(prepared.getMeetingById.get(first.id)).toBeNull()
  })
})