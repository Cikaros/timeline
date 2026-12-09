import { describe, expect, test } from 'bun:test'
import {
  meetingsForDate,
  findMeetingByCategory,
  categoryLabel,
  categoryLabels
} from './day-meetings.js'

const meetings = [
  { id: 3, date: '2026-12-05', category: 'travel', note: '去海边' },
  { id: 1, date: '2026-12-05T00:00:00.000Z', category: 'meetings', note: '' },
  { id: 2, date: '2026-12-05', category: 'birthday', note: '生日' },
  { id: 4, date: '2026-12-06', category: 'meetings', note: '' }
]

describe('meetingsForDate', () => {
  test('returns every record of the same day, not just the first', () => {
    const dayMeetings = meetingsForDate(meetings, '2026-12-05')

    expect(dayMeetings.map(meeting => meeting.id)).toEqual([1, 3, 2])
    expect(dayMeetings.map(meeting => meeting.category)).toEqual(['meetings', 'travel', 'birthday'])
  })

  test('ignores the time part and other days', () => {
    expect(meetingsForDate(meetings, '2026-12-06').map(meeting => meeting.id)).toEqual([4])
    expect(meetingsForDate(meetings, '2026-12-07')).toEqual([])
  })

  test('tolerates missing input', () => {
    expect(meetingsForDate(undefined, '2026-12-05')).toEqual([])
    expect(meetingsForDate([null, undefined], '2026-12-05')).toEqual([])
  })
})

describe('findMeetingByCategory', () => {
  test('finds the record of the requested category', () => {
    const dayMeetings = meetingsForDate(meetings, '2026-12-05')

    expect(findMeetingByCategory(dayMeetings, 'travel').id).toBe(3)
    expect(findMeetingByCategory(dayMeetings, 'dating')).toBeNull()
  })
})

describe('category helpers', () => {
  test('maps category ids to labels', () => {
    expect(categoryLabel('travel')).toBe('旅行')
    expect(categoryLabel('unknown')).toBe('unknown')
    expect(categoryLabels(meetingsForDate(meetings, '2026-12-05'))).toEqual(['见面', '旅行', '生日'])
  })
})