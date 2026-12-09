// src/calendar/day-meetings.js
import { MEETING_CATEGORIES } from '../utils/constants.js'

const CATEGORY_ORDER = new Map(MEETING_CATEGORIES.map((category, index) => [category.id, index]))

function categoryRank(category) {
  return CATEGORY_ORDER.has(category) ? CATEGORY_ORDER.get(category) : MEETING_CATEGORIES.length
}

function normalizeDate(value) {
  return String(value || '').split('T')[0]
}

/**
 * 按分类顺序稳定排序，保证同一天总是先显示同一类记录
 */
export function sortMeetingsByCategory(meetings) {
  return [...(meetings || [])].sort((left, right) => {
    const rankDiff = categoryRank(left?.category) - categoryRank(right?.category)
    if (rankDiff !== 0) return rankDiff
    return (left?.id || 0) - (right?.id || 0)
  })
}

/**
 * 取出某一天的全部记录（同一天允许存在多个分类）。
 * 返回值按分类顺序稳定排序，保证同一天总是先显示同一类记录。
 */
export function meetingsForDate(meetings, dateStr) {
  return sortMeetingsByCategory(
    (meetings || []).filter(meeting => meeting && normalizeDate(meeting.date) === dateStr)
  )
}

/**
 * 在某天的记录里查找指定分类的记录
 */
export function findMeetingByCategory(meetings, category) {
  return (meetings || []).find(meeting => (meeting?.category || 'meetings') === category) || null
}

export function categoryLabel(category) {
  return MEETING_CATEGORIES.find(item => item.id === category)?.name || category
}

/**
 * 生成“见面、旅行”这样的分类名列表，用于多记录提示
 */
export function categoryLabels(meetings) {
  return (meetings || []).map(meeting => categoryLabel(meeting?.category || 'meetings'))
}