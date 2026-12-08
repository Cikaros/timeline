import { describe, expect, test } from 'bun:test'
import { buildPosterModel } from './poster-model.js'
import { computePosterLayout } from './poster-layout.js'
import { drawPoster } from './poster-draw.js'
import { estimateTextWidth } from './text-wrap.js'

const TODAY = '2026-12-07'

// 最小桩：Path2D / DOMMatrix（poster-draw 会用到，浏览器里有，Bun 里没有）
class StubMatrix {
  translateSelf() { return this }
  scaleSelf() { return this }
}
class StubPath2D {
  addPath() {}
}

globalThis.DOMMatrix = StubMatrix
globalThis.Path2D = StubPath2D

function createRecordingContext() {
  const calls = []
  const gradient = { addColorStop() {} }
  const ctx = {
    font: '400 10px sans-serif',
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    textAlign: 'left',
    textBaseline: 'alphabetic',
    globalAlpha: 1,
    shadowColor: '',
    shadowBlur: 0,
    shadowOffsetY: 0,
    letterSpacing: '0px',
    clearRect() {},
    fillRect() {},
    save() {},
    restore() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    arcTo() {},
    arc() {},
    fill() {},
    stroke() {},
    createLinearGradient() { return gradient },
    createRadialGradient() { return gradient },
    // 按估算表返回宽度：从当前 font 里取 px 字号
    measureText(text) {
      const m = /([\d.]+)px/.exec(ctx.font || '')
      const size = m ? Number(m[1]) : 10
      return { width: estimateTextWidth(String(text), size) }
    },
    fillText(text, x, y) {
      calls.push({ text: String(text), x, y, font: ctx.font })
    }
  }
  return { ctx, calls }
}

function makeModel() {
  const longNote = '这是一段很长的中文备注用来测试换行效果需要在两行以上才能容纳得下所以最后一行会带省略号'
  const meetings = [
    { date: '2026-06-06', note: longNote, category: 'meetings' },
    { date: '2026-05-05', note: 'short english note', category: 'travel' },
    { date: '2026-04-04', note: '较短备注', category: 'dating' },
    { date: '2025-12-12' },
    { date: '2025-08-08' }
  ]
  return buildPosterModel({ meetings, firstMeetingDate: '2025-01-01' }, TODAY)
}

const FRAMES = [
  { name: 'PNG 1080x1440', w: 1080, h: 1440 },
  { name: 'PDF 2480x3508', w: 2480, h: 3508 }
]

describe('drawPoster 冒烟测试', () => {
  for (const frame of FRAMES) {
    test(`${frame.name}: 每次 fillText 的坐标与字体都合法`, () => {
      const model = makeModel()
      const layout = computePosterLayout(frame.w, frame.h, model)
      const { ctx, calls } = createRecordingContext()
      drawPoster(ctx, layout, model)

      expect(calls.length).toBeGreaterThan(0)
      for (const c of calls) {
        expect(Number.isFinite(c.x)).toBe(true)
        expect(Number.isFinite(c.y)).toBe(true)
        expect(c.font).not.toContain('NaN')
        expect(c.font).not.toContain('undefined')
      }

      // 标题“最近的记录”必须真的被绘制
      expect(calls.some(c => c.text === '最近的记录')).toBe(true)
    })

    test(`${frame.name}: 备注日期与备注正文位置不重叠`, () => {
      const model = makeModel()
      const layout = computePosterLayout(frame.w, frame.h, model)
      const { ctx, calls } = createRecordingContext()
      drawPoster(ctx, layout, model)

      // 备注正文以备注文字色绘制，日期行不应与其 y 相同
      const firstItem = layout.noteItems[0]
      const noteBody = calls.filter(c => c.text === firstItem.lines[0])
      expect(noteBody.length).toBeGreaterThan(0)
      expect(noteBody[0].y).toBeGreaterThan(firstItem.line1Y)
    })
  }
})
