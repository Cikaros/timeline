import { db, preparedStatements } from '../db/index.js'
import { parseInputToDates } from '../utils/dateParser.js'
import { getMeetingCategory, isMeetingCategory } from './categories.service.js'

export const MEETING_CATEGORY_CONFLICT = 'MEETING_CATEGORY_CONFLICT'

export function isMeetingCategoryConflict(error) {
  return error?.code === MEETING_CATEGORY_CONFLICT
}

function categoryConflictError(category) {
  const error = new Error(`该日期已存在「${getMeetingCategory(category)?.name || category}」记录`)
  error.code = MEETING_CATEGORY_CONFLICT
  return error
}

function isUniqueConstraintError(error) {
  return error?.code === 'SQLITE_CONSTRAINT_UNIQUE' || error?.errno === 2067
}

/**
 * 获取会议列表
 */
export function getMeetings(limit = 1000, offset = 0, category = '') {
  if (category && !isMeetingCategory(category)) return { rows: [], total: 0 }

  const total = category
    ? preparedStatements.getMeetingCountByCategory.get(category).count
    : preparedStatements.getMeetingCount.get().count
  const rows = category
    ? preparedStatements.getMeetingsByCategory.all(category, limit, offset)
    : preparedStatements.getMeetings.all(limit, offset)
  return { rows, total }
}

/**
 * 批量插入会议
 */
export function insertMeetings(input, note = '', category = 'meetings', dependencies = {}) {
  const { db: database = db, prepared } = dependencies
  const statements = prepared || preparedStatements
  const dates = parseInputToDates(input)
  if (dates.length === 0) return { inserted: [], skipped: [] }
  if (!isMeetingCategory(category)) throw new Error('请选择有效分类')

  const inserted = []
  const skipped = []

  const transaction = database.transaction(() => {
    for (const date of dates) {
      if (statements.getMeetingByDate.get(date, category)) {
        skipped.push(date)
        continue
      }
      const result = statements.insertMeeting.run(date, note, null, Date.now(), category)
      inserted.push({
        id: result.lastInsertRowid,
        date,
        note,
        category
      })
    }
  })

  transaction()
  return { inserted, skipped }
}

/**
 * 更新会议备注与分类
 *
 * 同一天同一分类只允许一条记录（UNIQUE(date, category)）。
 * 改分类前先检查目标分类是否已被占用，命中时抛出 MEETING_CATEGORY_CONFLICT，
 * 由控制器转换成 409，而不是让 SQLite 约束错误冒泡成 500。
 * @returns {number} 受影响的行数
 */
export function updateMeetingNote(id, note, category = 'meetings', dependencies = {}) {
  const { prepared } = dependencies
  const statements = prepared || preparedStatements
  if (!isMeetingCategory(category)) throw new Error('请选择有效分类')

  const current = statements.getMeetingById.get(id)
  if (!current) return 0

  if (current.category !== category && statements.getMeetingByDate.get(current.date, category)) {
    throw categoryConflictError(category)
  }

  try {
    const result = statements.updateMeetingNote.run(note, category, Date.now(), id)
    return result.changes
  } catch (error) {
    // 并发下预检可能失效，兜底把唯一约束冲突也映射为同一种业务错误。
    if (isUniqueConstraintError(error)) throw categoryConflictError(category)
    throw error
  }
}

/**
 * 删除会议
 * @returns {number} 受影响的行数
 */
export function deleteMeeting(id, dependencies = {}) {
  const { prepared } = dependencies
  const statements = prepared || preparedStatements
  const result = statements.deleteMeeting.run(id)
  return result.changes
}
