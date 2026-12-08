import { describe, expect, test } from 'bun:test'
import { buildPosterModel } from './poster-model.js'
import { computePosterLayout } from './poster-layout.js'

const TODAY = '2026-12-07'
const FRAMES = [
  { name: 'PNG 1080x1440', w: 1080, h: 1440 },
  { name: 'PDF 2480x3508', w: 2480, h: 3508 }
]

function makeModel(overrides) {
  return buildPosterModel({
    meetings: [{ date: '2026-01-01', note: '第一次见面' }],
    firstMeetingDate: '2026-01-01',
    ...overrides
  }, TODAY)
}

function rectsOverlap(a, b) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
}

// 收集实际绘制矩形（footer、各块，以及块内条目）
function collectRects(layout) {
  const rects = []
  const blocks = layout.blocks
  for (const key of Object.keys(blocks)) {
    const b = blocks[key]
    // hero 的可见范围是心形本身，不包含字幕留白
    if (key === 'hero') {
      rects.push({ x: b.heartX, y: b.heartY, w: b.heartW, h: b.heartH, name: 'heart' })
      continue
    }
    rects.push({ x: b.x, y: b.y, w: b.w, h: b.h, name: key })
  }
  for (const it of layout.statItems) rects.push({ x: it.x, y: it.y, w: it.w, h: it.h, name: 'stat' })
  for (const it of layout.legendItems) rects.push({ x: it.x, y: it.y, w: it.w, h: it.h, name: 'legend' })
  for (const it of layout.noteItems) rects.push({ x: it.x, y: it.y, w: it.w, h: it.h, name: 'note' })
  // 各年热力图网格
  for (const band of layout.heatBands) {
    rects.push({ x: band.gridX, y: band.gridY, w: band.gridW, h: band.gridH, name: 'grid' })
  }
  return rects
}

function assertContained(layout, frame) {
  const margin = layout.margin
  for (const b of Object.values(layout.blocks)) {
    expect(b.x).toBeGreaterThanOrEqual(margin - 0.5)
    expect(b.x + b.w).toBeLessThanOrEqual(frame.w - margin + 0.5)
    expect(b.y).toBeGreaterThanOrEqual(margin - 0.5)
    expect(b.y + b.h).toBeLessThanOrEqual(frame.h - margin + 0.5)
  }
  for (const r of collectRects(layout)) {
    expect(r.y).toBeGreaterThanOrEqual(margin - 0.5)
    expect(r.y + r.h).toBeLessThanOrEqual(frame.h - margin + 0.5)
    expect(r.x).toBeGreaterThanOrEqual(margin - 0.5)
    expect(r.x + r.w).toBeLessThanOrEqual(frame.w - margin + 0.5)
  }
  // 顶层块之间互不重叠
  const blocks = Object.values(layout.blocks)
  for (let i = 0; i < blocks.length; i++) {
    for (let j = i + 1; j < blocks.length; j++) {
      expect(rectsOverlap(blocks[i], blocks[j])).toBe(false)
    }
  }
  // 同层条目之间不重叠
  for (let i = 0; i < layout.statItems.length; i++) {
    for (let j = i + 1; j < layout.statItems.length; j++) {
      expect(rectsOverlap(layout.statItems[i], layout.statItems[j])).toBe(false)
    }
  }
  for (let i = 0; i < layout.noteItems.length; i++) {
    for (let j = i + 1; j < layout.noteItems.length; j++) {
      expect(rectsOverlap(layout.noteItems[i], layout.noteItems[j])).toBe(false)
    }
  }
  for (let i = 0; i < layout.heatBands.length; i++) {
    for (let j = i + 1; j < layout.heatBands.length; j++) {
      const a = layout.heatBands[i]
      const b = layout.heatBands[j]
      expect(rectsOverlap(
        { x: a.x, y: a.y, w: a.w, h: a.h },
        { x: b.x, y: b.y, w: b.w, h: b.h }
      )).toBe(false)
    }
  }
}

describe('computePosterLayout', () => {
  for (const frame of FRAMES) {
    test(`${frame.name}: 所有块都在边距内且不重叠`, () => {
      const layout = computePosterLayout(frame.w, frame.h, makeModel())
      assertContained(layout, frame)
    })
  }

  test('1080x1440：多年数据下减少热力图年数', () => {
    const meetings = []
    for (const y of [2022, 2023, 2024, 2025, 2026]) meetings.push({ date: `${y}-03-03` })
    const model = buildPosterModel({ meetings, firstMeetingDate: '2022-03-03' }, TODAY)
    const layout = computePosterLayout(1080, 1440, model)
    expect(layout.heatBands.length).toBeLessThanOrEqual(4)
    expect(layout.hiddenYears).toBeGreaterThan(0)
    const minY = Math.min(...layout.heatBands.map(b => b.y))
    const maxY = Math.max(...layout.heatBands.map(b => b.y + b.h))
    expect(minY).toBeGreaterThan(0)
    expect(maxY).toBeLessThan(1440)
  })

  test('没有备注时不生成备注块', () => {
    const model = makeModel({ meetings: [{ date: '2026-01-01' }] })
    expect(model.recentNotes.length).toBe(0)
    const layout = computePosterLayout(1080, 1440, model)
    expect(layout.blocks.notes).toBeUndefined()
    expect(layout.noteItems).toEqual([])
  })

  test('没有任何记录时仍能排布', () => {
    const model = buildPosterModel({ meetings: [], firstMeetingDate: null }, TODAY)
    const layout = computePosterLayout(1080, 1440, model)
    expect(layout.blocks.hero).toBeTruthy()
    expect(layout.blocks.foot.y).toBeGreaterThan(0)
    expect(layout.blocks.foot.y + layout.blocks.foot.h).toBeLessThanOrEqual(1440)
  })

  test('超过 4 年年份仍有“另有 N 年”说明', () => {
    const meetings = []
    for (const y of [2019, 2020, 2021, 2022, 2023]) meetings.push({ date: `${y}-05-05` })
    const model = buildPosterModel({ meetings, firstMeetingDate: '2019-05-05' }, TODAY)
    const layout = computePosterLayout(1080, 1440, model)
    expect(layout.heatNote).toBeTruthy()
    expect(layout.heatNote.text).toContain('另有')
    expect(layout.hiddenYears).toBeGreaterThan(0)
  })

  test('gap 在压缩范围内仍为正', () => {
    const layout = computePosterLayout(1080, 1440, makeModel())
    expect(layout.gap).toBeGreaterThan(0)
    expect(layout.gap).toBeLessThanOrEqual(44 * (1080 / 1080))
  })
})

describe('热力图宽度', () => {
  for (const frame of FRAMES) {
    test(`${frame.name}: 放得下时网格宽度等于内容宽度`, () => {
      const s = frame.w / 1080
      const model = buildPosterModel({
        meetings: [{ date: '2026-05-05' }],
        firstMeetingDate: '2026-01-01'
      }, TODAY)
      const layout = computePosterLayout(frame.w, frame.h, model)
      expect(layout.heatBands.length).toBeGreaterThanOrEqual(1)
      const band = layout.heatBands[0]
      // 单个年份即最大列数的年份，网格应撑满内容宽度
      expect(Math.abs(band.gridW - layout.contentW)).toBeLessThanOrEqual(1)
      expect(band.pitch).toBeGreaterThanOrEqual(11 * s - 1e-9)
    })
  }
})

describe('备注条目', () => {
  test('行数不超过 2，一行条目比两行条目矮', () => {
    const longNote = '这是一段很长的中文备注用来测试换行效果需要在两行以上才能容纳得下所以最后一行会带省略号并且还要再长一些确保一定超过一行'
    const shortNote = '短备注'
    const meetings = [
      { date: '2026-06-06', note: longNote, category: 'meetings' },
      { date: '2026-05-05', note: shortNote, category: 'travel' }
    ]
    const model = buildPosterModel({ meetings, firstMeetingDate: '2026-01-01' }, TODAY)
    const layout = computePosterLayout(1080, 1440, model)
    const items = layout.noteItems
    expect(items.length).toBe(2)
    for (const it of items) {
      expect(it.lines.length).toBeGreaterThanOrEqual(1)
      expect(it.lines.length).toBeLessThanOrEqual(2)
    }
    const longItem = items.find(it => it.note === longNote)
    const shortItem = items.find(it => it.note === shortNote)
    expect(longItem.lines.length).toBe(2)
    expect(shortItem.lines.length).toBe(1)
    expect(shortItem.h).toBeLessThan(longItem.h)
  })

  test('备注卡片高度包含标题与所有条目', () => {
    const meetings = [
      { date: '2026-06-06', note: '一二三四五六七八九十' },
      { date: '2026-05-05', note: '甲乙丙丁' }
    ]
    const model = buildPosterModel({ meetings, firstMeetingDate: '2026-01-01' }, TODAY)
    const layout = computePosterLayout(1080, 1440, model)
    const notes = layout.blocks.notes
    const lastItem = layout.noteItems[layout.noteItems.length - 1]
    expect(lastItem.y + lastItem.h).toBeLessThanOrEqual(notes.y + notes.h)
    expect(layout.noteItems[0].y).toBeGreaterThan(notes.titleY)
  })
})

describe('垂直空间降级', () => {
  const frame = { w: 1080, h: 1440 }

  function heavyModel() {
    const longNote = '这是一段很长的中文备注用来测试换行效果需要在两行以上才能容纳得下所以最后一行会带省略号并且还要再长一些确保一定超过一行'
    const meetings = []
    for (const y of [2023, 2024, 2025, 2026]) meetings.push({ date: `${y}-03-03` })
    for (const d of ['2026-06-06', '2026-05-05', '2026-04-04']) {
      meetings.push({ date: d, note: longNote })
    }
    return buildPosterModel({ meetings, firstMeetingDate: '2023-03-03' }, TODAY)
  }

  test('4 年 + 3 条两行备注：所有块在边距内且不重叠', () => {
    const layout = computePosterLayout(frame.w, frame.h, heavyModel())
    assertContained(layout, frame)
    expect(layout.gap).toBeGreaterThanOrEqual(14 * (frame.w / 1080) - 1e-9)
  })

  test('按顺序降级：先压间距，再压 pitch，再缩心形，最后减年数', () => {
    const model = heavyModel()
    const layout = computePosterLayout(frame.w, frame.h, model)
    // 块间距降到下限，pitch 不低于下限
    expect(layout.gap).toBeLessThan(28 * (frame.w / 1080) + 1e-9)
    for (const band of layout.heatBands) {
      expect(band.pitch).toBeGreaterThanOrEqual(11 * (frame.w / 1080) - 1e-9)
    }
  })

  test('理想放得下时用舒适间距（不触发降级）', () => {
    const model = makeModel()
    const layout = computePosterLayout(frame.w, frame.h, model)
    expect(layout.gap).toBeGreaterThanOrEqual(28 * (frame.w / 1080) - 1e-9)
  })
})

describe('年份优先的降级顺序', () => {
  const LONG_NOTE = '这是一段很长的中文备注用来测试换行效果需要在两行以上才能容纳得下所以最后一行会带省略号并且还要再长一些确保一定超过一行'
  const SHORT_NOTE = '短的备注'

  // 两年数据、三条备注：最近 1 条两行 + 2 条一行
  function twoYearModel() {
    const meetings = [
      { date: '2025-03-03' },
      { date: '2026-03-03' },
      { date: '2026-06-06', note: LONG_NOTE },
      { date: '2026-05-05', note: SHORT_NOTE },
      { date: '2026-04-04', note: SHORT_NOTE }
    ]
    return buildPosterModel({ meetings, firstMeetingDate: '2025-03-03' }, TODAY)
  }

  // 四年数据、三条备注：最近 1 条一行 + 2 条两行
  function fourYearModel() {
    const meetings = [
      { date: '2023-03-03' },
      { date: '2024-03-03' },
      { date: '2025-03-03' },
      { date: '2026-03-03' },
      { date: '2026-06-06', note: SHORT_NOTE },
      { date: '2026-05-05', note: LONG_NOTE },
      { date: '2026-04-04', note: LONG_NOTE }
    ]
    return buildPosterModel({ meetings, firstMeetingDate: '2023-03-03' }, TODAY)
  }

  const bigFrame = { w: 2480, h: 3508 }
  const smallFrame = { w: 1080, h: 1440 }

  // 核对一组降级结果：年份带数、备注条数、心形系数、步距与块间距（后两者按 s 折算后保留一位小数）
  function assertLayout(layout, frame, expected) {
    const s = frame.w / 1080
    expect(layout.heatBands.length).toBe(expected.bands)
    expect(layout.noteCount).toBe(expected.notes)
    expect(layout.noteItems.length).toBe(expected.notes)
    expect(layout.blocks.hero.heartW / layout.contentW).toBeCloseTo(expected.heart, 2)
    expect(layout.heatBands[0].pitch / s).toBeCloseTo(expected.pitch, 1)
    expect(layout.gap / s).toBeCloseTo(expected.gap, 1)
    assertContained(layout, frame)
  }

  test('1080x1440 两年数据：2 个年份带、3 条备注、心形 0.36、步距 17.5、块间距 15.0', () => {
    // 两年数据自然放得下不触发降级
    assertLayout(computePosterLayout(smallFrame.w, smallFrame.h, twoYearModel()), smallFrame, {
      bands: 2, notes: 3, heart: 0.36, pitch: 17.5, gap: 15.0
    })
  })

  test('1080x1440 四年数据：4 个年份带、1 条备注、心形 0.36、步距 11.5、块间距 15.0', () => {
    assertLayout(computePosterLayout(smallFrame.w, smallFrame.h, fourYearModel()), smallFrame, {
      bands: 4, notes: 1, heart: 0.36, pitch: 11.5, gap: 15.0
    })
  })

  test('2480x3508 四年数据：4 个年份带、2 条备注、心形 0.36、步距 12.0、块间距 14.0', () => {
    // 此画幅下 3 条备注卡片放不下，降为 2 条
    assertLayout(computePosterLayout(bigFrame.w, bigFrame.h, fourYearModel()), bigFrame, {
      bands: 4, notes: 2, heart: 0.36, pitch: 12.0, gap: 14.0
    })
  })

  test('没有任何记录也没有备注时仍能排布，数字有限', () => {
    const model = buildPosterModel({ meetings: [], firstMeetingDate: null }, TODAY)
    const layout = computePosterLayout(1080, 1440, model)
    expect(layout.noteItems).toEqual([])
    expect(layout.noteCount).toBe(0)
    const nums = [
      layout.gap, layout.margin, layout.width, layout.height,
      layout.blocks.hero.y, layout.blocks.foot.y
    ]
    for (const n of nums) expect(Number.isFinite(n)).toBe(true)
  })
})
