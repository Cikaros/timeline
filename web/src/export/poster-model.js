// src/export/poster-model.js
// 纯函数：把见面记录与“今天”转换为海报所需的数据模型，全部使用 UTC。

const ONE_DAY = 24 * 60 * 60 * 1000
const MAX_HEAT_YEARS = 4
const MAX_RECENT_NOTES = 3
const WEEK_ROWS = 7

// 分类定义，颜色与 styles.css 的 .category-* 保持一致
export const CATEGORY_DEFS = [
  { id: 'meetings', name: '见面', color: '#ff5c8a' },
  { id: 'travel', name: '旅行', color: '#59B3F3' },
  { id: 'dating', name: '约会', color: '#FF8FB1' },
  { id: 'anniversary', name: '纪念日', color: '#C77DFF' },
  { id: 'birthday', name: '生日', color: '#FFD166' }
]

function pad2(n) {
  return String(n).padStart(2, '0')
}

function formatUTC(date) {
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`
}

function toDateStr(value) {
  if (!value) return null
  if (value instanceof Date) return formatUTC(value)
  if (typeof value === 'string') {
    const s = value.slice(0, 10)
    return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null
  }
  return null
}

function dayNumber(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number)
  return Date.UTC(y, (m || 1) - 1, d || 1) / ONE_DAY
}

function formatDayNumber(n) {
  return formatUTC(new Date(n * ONE_DAY))
}

function daysBetween(a, b) {
  return dayNumber(b) - dayNumber(a)
}

function fullMonthsBetween(a, b) {
  const [ay, am, ad] = a.split('-').map(Number)
  const [by, bm, bd] = b.split('-').map(Number)
  let months = (by - ay) * 12 + (bm - am)
  if (bd < ad) months -= 1
  return Math.max(0, months)
}

function computeLongestStreak(meetings) {
  const dates = [...new Set(meetings.map(m => m.date))]
  if (!dates.length) return 0
  const nums = dates.map(dayNumber).sort((a, b) => a - b)
  let best = 1
  let current = 1
  for (let i = 1; i < nums.length; i++) {
    current = nums[i] === nums[i - 1] + 1 ? current + 1 : 1
    if (current > best) best = current
  }
  return best
}

function buildYearBand(year, startDate, todayStr, dayCategory) {
  const jan1 = new Date(Date.UTC(year, 0, 1))
  const jan1Day = jan1.getTime() / ONE_DAY
  const janWeekday = jan1.getUTCDay() || 7 // 1=周一 … 7=周日
  const firstMonday = jan1Day - (janWeekday - 1)

  const dec31 = new Date(Date.UTC(year, 11, 31))
  const dec31Day = dec31.getTime() / ONE_DAY
  const decWeekday = dec31.getUTCDay() || 7
  const lastMonday = dec31Day - (decWeekday - 1)

  const columns = Math.round((lastMonday - firstMonday) / 7) + 1

  const cells = []
  for (let col = 0; col < columns; col++) {
    for (let row = 0; row < WEEK_ROWS; row++) {
      const date = formatDayNumber(firstMonday + col * 7 + row)
      if (Number(date.slice(0, 4)) !== year) continue // 属于相邻年份的补位，留白
      if (date > todayStr) continue // 未来留白
      if (startDate && date < startDate) continue // 第一次见面之前留白
      const category = dayCategory.get(date) || null
      cells.push({ col, row, date, category, kind: category ? 'record' : 'empty' })
    }
  }

  const monthLabels = [0, 3, 6, 9]
    .map(m => ({ month: m + 1, col: Math.floor((Date.UTC(year, m, 1) / ONE_DAY - firstMonday) / 7) }))
    .filter(ml => ml.col >= 0 && ml.col < columns)

  return { year, columns, cells, monthLabels }
}

/**
 * 构建海报数据模型
 * @param {object} data - { meetings, firstMeetingDate }
 * @param {Date|string} today - 今天的日期（UTC）
 */
export function buildPosterModel(data, today) {
  const rawMeetings = Array.isArray(data?.meetings) ? data.meetings : []
  const meetings = rawMeetings
    .map(m => {
      const date = toDateStr(m?.date)
      if (!date) return null
      return {
        date,
        category: m.category || 'meetings',
        note: typeof m.note === 'string' ? m.note.trim() : ''
      }
    })
    .filter(Boolean)

  const todayStr = toDateStr(today) || formatUTC(new Date())
  const firstMeetingDate = toDateStr(data?.firstMeetingDate)

  const earliest = meetings.length
    ? meetings.reduce((min, m) => (m.date < min ? m.date : min), meetings[0].date)
    : null
  const startDate = firstMeetingDate || earliest
  const hasFirstMeeting = !!firstMeetingDate

  const total = meetings.length
  const days = startDate ? Math.max(0, daysBetween(startDate, todayStr)) : null
  const months = startDate ? fullMonthsBetween(startDate, todayStr) : null
  const longestStreak = computeLongestStreak(meetings)

  const counts = new Map()
  for (const m of meetings) counts.set(m.category, (counts.get(m.category) || 0) + 1)
  const categories = CATEGORY_DEFS.map(def => ({
    ...def,
    count: counts.get(def.id) || 0
  }))

  // 同一天多个分类时取第一个；未知分类落到见面
  const dayCategory = new Map()
  for (const m of meetings) {
    if (dayCategory.has(m.date)) continue
    dayCategory.set(
      m.date,
      CATEGORY_DEFS.some(d => d.id === m.category) ? m.category : 'meetings'
    )
  }

  const recentNotes = meetings
    .filter(m => m.note)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, MAX_RECENT_NOTES)
    .map(m => {
      const def = CATEGORY_DEFS.find(d => d.id === m.category) || CATEGORY_DEFS[0]
      return { date: m.date, category: m.category, color: def.color, name: def.name, note: m.note }
    })

  // 按年构建热力图，最多展示最近 4 年
  const todayYear = Number(todayStr.slice(0, 4))
  const startYear = startDate ? Number(startDate.slice(0, 4)) : todayYear
  const yearList = []
  for (let y = startYear; y <= todayYear; y++) yearList.push(y)
  if (!yearList.length) yearList.push(todayYear)

  const allBands = yearList.map(y => buildYearBand(y, startDate, todayStr, dayCategory))
  const yearBands = allBands.slice(-MAX_HEAT_YEARS).reverse()
  const hiddenYears = Math.max(0, allBands.length - yearBands.length)

  return {
    today: todayStr,
    firstMeetingDate,
    startDate,
    hasFirstMeeting,
    total,
    days,
    months,
    longestStreak,
    categories,
    recentNotes,
    yearBands,
    hiddenYears,
    hero: hasFirstMeeting
      ? { value: days ?? 0, unit: '天', caption: '从第一次相遇算起' }
      : { value: total, unit: '次', caption: '每一次都算数' },
    stats: [
      { label: '总次数', value: `${total} 次` },
      { label: '跨越月数', value: `${months ?? 0} 个月` },
      { label: '最长连续天数', value: `${longestStreak} 天` }
    ],
    brand: 'TIMELINE · 见面记录',
    title: '我们的见面记录',
    subtitle: '记录每一次相聚，记录属于我们的时光',
    notesTitle: '最近的记录',
    startLabel: startDate ? `自 ${startDate} 起` : null,
    generatedLabel: `Timeline · 生成于 ${todayStr}`
  }
}
