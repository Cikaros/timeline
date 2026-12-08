import { describe, expect, test } from 'bun:test'
import { buildPosterModel, CATEGORY_DEFS } from './poster-model.js'

const TODAY = '2026-12-07'

describe('buildPosterModel', () => {
  test('按分类统计次数，并包含 0 次分类', () => {
    const model = buildPosterModel({
      meetings: [
        { date: '2026-01-01', category: 'meetings' },
        { date: '2026-02-02', category: 'travel' },
        { date: '2026-02-03', category: 'travel' },
        { date: '2026-03-03' } // 缺省分类 → meetings
      ],
      firstMeetingDate: '2026-01-01'
    }, TODAY)

    expect(model.total).toBe(4)
    const byId = Object.fromEntries(model.categories.map(c => [c.id, c.count]))
    expect(byId.meetings).toBe(2)
    expect(byId.travel).toBe(2)
    expect(byId.dating).toBe(0)
    expect(byId.anniversary).toBe(0)
    expect(byId.birthday).toBe(0)
    expect(model.categories.length).toBe(CATEGORY_DEFS.length)
    expect(model.categories.every(c => typeof c.color === 'string')).toBe(true)
  })

  test('天数按 UTC 计算，与 daysBetween 一致', () => {
    const model = buildPosterModel({
      meetings: [{ date: '2026-01-01' }],
      firstMeetingDate: '2026-01-01'
    }, TODAY)
    expect(model.days).toBe(340)
    expect(model.hero).toEqual({ value: 340, unit: '天', caption: '从第一次相遇算起' })
  })

  test('跨越月数按整天满月计算', () => {
    const model = buildPosterModel({
      meetings: [{ date: '2026-01-15' }],
      firstMeetingDate: '2026-01-15'
    }, TODAY)
    // 1/15 → 12/7，不足 11 整月
    expect(model.months).toBe(10)
  })

  test('最长连续天数取连续有记录的最长区间', () => {
    const model = buildPosterModel({
      meetings: [
        { date: '2026-01-01' },
        { date: '2026-01-02' },
        { date: '2026-01-03' },
        { date: '2026-01-10' },
        { date: '2026-01-11' }
      ],
      firstMeetingDate: '2026-01-01'
    }, TODAY)
    expect(model.longestStreak).toBe(3)
  })

  test('同一天多条记录不重复累加连续天数', () => {
    const model = buildPosterModel({
      meetings: [
        { date: '2026-01-01', category: 'meetings' },
        { date: '2026-01-01', category: 'travel' }
      ],
      firstMeetingDate: '2026-01-01'
    }, TODAY)
    expect(model.longestStreak).toBe(1)
  })

  test('跨年数据按年份拆分热力图', () => {
    const model = buildPosterModel({
      meetings: [
        { date: '2024-05-05' },
        { date: '2025-06-06' },
        { date: '2026-07-07' }
      ],
      firstMeetingDate: '2024-05-05'
    }, TODAY)
    const years = model.yearBands.map(b => b.year)
    expect(years).toContain(2024)
    expect(years).toContain(2025)
    expect(years).toContain(2026)
    expect(model.hiddenYears).toBe(0)
  })

  test('年份过多时最多展示最近 4 年', () => {
    const meetings = []
    for (const y of [2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026]) {
      meetings.push({ date: `${y}-03-03` })
    }
    const model = buildPosterModel({ meetings, firstMeetingDate: '2019-03-03' }, TODAY)
    expect(model.yearBands.length).toBe(4)
    expect(model.yearBands.map(b => b.year)).toEqual([2026, 2025, 2024, 2023])
    expect(model.hiddenYears).toBe(4)
  })

  test('热力图列从周一开始，记录日期按分类着色', () => {
    const model = buildPosterModel({
      meetings: [{ date: '2026-01-05', category: 'birthday' }], // 2026-01-05 是周一
      firstMeetingDate: '2026-01-01'
    }, TODAY)
    const band = model.yearBands.find(b => b.year === 2026)
    const cell = band.cells.find(c => c.date === '2026-01-05')
    expect(cell).toBeTruthy()
    expect(cell.row).toBe(0)
    expect(cell.category).toBe('birthday')
  })

  test('第一次见面之前的日期留白，未来日期留白', () => {
    const model = buildPosterModel({
      meetings: [{ date: '2026-02-01' }],
      firstMeetingDate: '2026-02-01'
    }, TODAY)
    const band = model.yearBands.find(b => b.year === 2026)
    expect(band.cells.some(c => c.date === '2026-01-01')).toBe(false)
    expect(band.cells.some(c => c.date > TODAY)).toBe(false)
    expect(band.cells.some(c => c.date === '2026-12-01')).toBe(true)
  })

  test('没有设置第一次见面日期时用最早记录，心形里放总次数', () => {
    const model = buildPosterModel({
      meetings: [
        { date: '2026-01-01' },
        { date: '2026-03-01' }
      ],
      firstMeetingDate: null
    }, TODAY)
    expect(model.hasFirstMeeting).toBe(false)
    expect(model.startDate).toBe('2026-01-01')
    expect(model.hero).toEqual({ value: 2, unit: '次', caption: '每一次都算数' })
  })

  test('没有任何记录时不崩溃', () => {
    const model = buildPosterModel({ meetings: [], firstMeetingDate: null }, TODAY)
    expect(model.total).toBe(0)
    expect(model.days).toBeNull()
    expect(model.months).toBeNull()
    expect(model.longestStreak).toBe(0)
    expect(model.recentNotes).toEqual([])
    expect(model.startDate).toBeNull()
    expect(model.startLabel).toBeNull()
    expect(model.categories.every(c => c.count === 0)).toBe(true)
  })

  test('最近的备注按日期倒序，最多 3 条', () => {
    const meetings = [
      { date: '2026-01-01', note: '第一次' },
      { date: '2026-02-01', note: '第二次' },
      { date: '2026-03-01', note: '第三次' },
      { date: '2026-04-01', note: '第四次' },
      { date: '2026-01-02', note: '' }
    ]
    const model = buildPosterModel({ meetings, firstMeetingDate: '2026-01-01' }, TODAY)
    expect(model.recentNotes.length).toBe(3)
    expect(model.recentNotes.map(n => n.date)).toEqual(['2026-04-01', '2026-03-01', '2026-02-01'])
  })

  test('生成标签与起始标签', () => {
    const model = buildPosterModel({
      meetings: [{ date: '2026-01-01' }],
      firstMeetingDate: '2026-01-01'
    }, TODAY)
    expect(model.startLabel).toBe('自 2026-01-01 起')
    expect(model.generatedLabel).toBe('Timeline · 生成于 2026-12-07')
  })
})
