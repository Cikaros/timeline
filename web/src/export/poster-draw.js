// src/export/poster-draw.js
// 把 layout + model 画到 Canvas 2D 上。仅在浏览器（有 canvas）环境里使用。

import { CATEGORY_DEFS } from './poster-model.js'

const FONT_STACK = '"PingFang SC", "Microsoft YaHei", "Noto Sans SC", "Helvetica Neue", Arial, sans-serif'

const HEART_PATH_D =
  'M23.6,0C20.4,0,17.9,1.8,16,4.1C14.1,1.8,11.6,0,8.4,0C3.8,0,0,3.8,0,8.4c0,9.8,16,21.2,16,21.2s16-11.4,16-21.2C32,3.8,28.2,0,23.6,0z'

const HEART_VB = { x: -2, y: -2, w: 36, h: 33.6 }
const EMPTY_CELL = 'rgba(255,92,138,0.13)'

const CATEGORY_COLORS = Object.fromEntries(CATEGORY_DEFS.map(d => [d.id, d.color]))

function font(weight, size) {
  return `${weight} ${Math.round(size)}px ${FONT_STACK}`
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + rr, y)
  ctx.lineTo(x + w - rr, y)
  ctx.arcTo(x + w, y, x + w, y + rr, rr)
  ctx.lineTo(x + w, y + h - rr)
  ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr)
  ctx.lineTo(x + rr, y + h)
  ctx.arcTo(x, y + h, x, y + h - rr, rr)
  ctx.lineTo(x, y + rr)
  ctx.arcTo(x, y, x + rr, y, rr)
  ctx.closePath()
}

function heartMatrix(rectX, rectY, rectW, rectH) {
  const m = new DOMMatrix()
  m.translateSelf(rectX, rectY)
  m.scaleSelf(rectW / HEART_VB.w, rectH / HEART_VB.h)
  m.translateSelf(-HEART_VB.x, -HEART_VB.y)
  return m
}

// Path2D 的变换必须烘焙进路径（fill 不接受 matrix 参数）
function heartPathFor(matrix) {
  const p = new Path2D()
  p.addPath(new Path2D(HEART_PATH_D), matrix)
  return p
}

function ellipsize(ctx, text, maxWidth) {
  if (ctx.measureText(text).width <= maxWidth) return text
  let lo = 0
  let hi = text.length
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2)
    if (ctx.measureText(text.slice(0, mid) + '…').width <= maxWidth) lo = mid
    else hi = mid - 1
  }
  return text.slice(0, lo) + '…'
}

function drawBackground(ctx, layout) {
  const { width, height } = layout
  const g = ctx.createLinearGradient(0, 0, width, height)
  g.addColorStop(0, '#fff0f6')
  g.addColorStop(1, '#ffe6f0')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, width, height)

  ctx.save()
  ctx.globalAlpha = 0.5
  ctx.fillStyle = '#ffd6e7'
  ctx.beginPath()
  ctx.arc(width * 0.06, height * 0.04, width * 0.16, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.arc(width * 0.94, height * 0.9, width * 0.2, 0, Math.PI * 2)
  ctx.fill()

  const deco = [
    { x: width * 0.9, y: height * 0.045, s: width * 0.12, a: 0.4 },
    { x: width * 0.08, y: height * 0.93, s: width * 0.1, a: 0.34 }
  ]
  for (const d of deco) {
    ctx.save()
    ctx.globalAlpha = d.a
    ctx.fillStyle = '#ffc2da'
    ctx.fill(heartPathFor(heartMatrix(d.x - d.s / 2, d.y - d.s * (29.6 / 32) / 2, d.s, d.s * (29.6 / 32))))
    ctx.restore()
  }
  ctx.restore()
}

function drawText(ctx, text, x, y, {
  size, weight = 400, color = '#222', align = 'center', baseline = 'middle', letterSpacing = 0
}) {
  ctx.font = font(weight, size)
  ctx.fillStyle = color
  ctx.textAlign = align
  ctx.textBaseline = baseline
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${letterSpacing}px`
  ctx.fillText(text, x, y)
}

function drawHero(ctx, layout, model) {
  const hero = layout.blocks.hero
  const fs = layout.fontSizes

  ctx.save()
  const glow = ctx.createRadialGradient(
    hero.cx, hero.heartY + hero.heartH * 0.42, 0,
    hero.cx, hero.heartY + hero.heartH * 0.42, hero.heartW * 0.95
  )
  glow.addColorStop(0, 'rgba(255,92,138,0.32)')
  glow.addColorStop(1, 'rgba(255,92,138,0)')
  ctx.fillStyle = glow
  ctx.fillRect(
    hero.cx - hero.heartW * 1.4, hero.heartY - hero.heartH * 0.35,
    hero.heartW * 2.8, hero.heartH * 2.1
  )
  ctx.restore()

  ctx.save()
  const g = ctx.createLinearGradient(0, hero.heartY, 0, hero.heartY + hero.heartH)
  g.addColorStop(0, '#ff5c8a')
  g.addColorStop(1, '#ff2e6d')
  ctx.shadowColor = 'rgba(255,46,109,0.32)'
  ctx.shadowBlur = hero.heartW * 0.14
  ctx.shadowOffsetY = hero.heartW * 0.03
  ctx.fillStyle = g
  ctx.fill(heartPathFor(heartMatrix(hero.heartX, hero.heartY, hero.heartW, hero.heartH)))
  ctx.restore()

  const numberY = hero.heartY + hero.heartH * 0.4
  let numberSize = fs.heroNumber
  const maxNumberW = hero.heartW * 0.8
  ctx.font = font(800, numberSize)
  while (numberSize > fs.heroNumber * 0.5 && ctx.measureText(String(model.hero.value)).width > maxNumberW) {
    numberSize *= 0.94
    ctx.font = font(800, numberSize)
  }
  drawText(ctx, String(model.hero.value), hero.cx, numberY, {
    size: numberSize, weight: 800, color: '#ffffff'
  })
  drawText(ctx, model.hero.unit, hero.cx, numberY + numberSize * 0.72, {
    size: fs.heroUnit, weight: 700, color: 'rgba(255,255,255,0.95)'
  })

  const captionCenterY = hero.captionY + (hero.h - hero.heartH) / 2
  drawText(ctx, model.hero.caption, hero.cx, captionCenterY, {
    size: fs.heroCaption, weight: 500, color: '#6b6b6b'
  })
}

function drawStats(ctx, layout) {
  const fs = layout.fontSizes
  for (const it of layout.statItems) {
    if (it.fill) {
      ctx.fillStyle = it.fill
      ctx.strokeStyle = it.stroke
      ctx.lineWidth = layout.scale
      roundRectPath(ctx, it.x, it.y, it.w, it.h, it.radius)
      ctx.fill()
      ctx.stroke()
    }
    drawText(ctx, it.value, it.cx, it.y + it.h * 0.42, {
      size: fs.statValue, weight: 800, color: '#ff2e6d'
    })
    drawText(ctx, it.label, it.cx, it.y + it.h * 0.76, {
      size: fs.statLabel, weight: 400, color: '#6b6b6b'
    })
  }
}

function drawLegend(ctx, layout) {
  const fs = layout.fontSizes
  for (const it of layout.legendItems) {
    let size = fs.legend
    let label = `${it.name} ${it.count}`
    let dotR = size * 0.42
    let dotGap = size * 0.6
    let textW
    // 若整体放不进单个图例格，按比例缩小字号
    for (let guard = 0; guard < 8; guard++) {
      ctx.font = font(500, size)
      textW = ctx.measureText(label).width
      if (dotR * 2 + dotGap + textW <= it.w) break
      size *= 0.94
      dotR = size * 0.42
      dotGap = size * 0.6
    }
    const totalW = dotR * 2 + dotGap + textW
    const startX = it.x + (it.w - totalW) / 2
    const cy = it.y + it.h / 2

    ctx.fillStyle = it.color
    ctx.beginPath()
    ctx.arc(startX + dotR, cy, dotR, 0, Math.PI * 2)
    ctx.fill()

    drawText(ctx, label, startX + dotR * 2 + dotGap, cy, {
      size, weight: 500, color: '#444', align: 'left'
    })
  }
}

function drawHeatmap(ctx, layout) {
  const fs = layout.fontSizes
  for (const band of layout.heatBands) {
    drawText(ctx, String(band.year), band.x, band.y + fs.bandYear * 0.9, {
      size: fs.bandYear, weight: 800, color: '#ff5c8a', align: 'left'
    })

    for (const ml of band.monthLabels) {
      drawText(ctx, `${ml.month}月`, band.gridX + ml.col * band.pitch, band.y + fs.bandMonth * 0.95, {
        size: fs.bandMonth, weight: 400, color: '#9a9a9a', align: 'left'
      })
    }

    const radius = band.cell * 0.25
    for (const cell of band.cells) {
      const x = band.gridX + cell.col * band.pitch
      const y = band.gridY + cell.row * band.pitch
      ctx.fillStyle = cell.kind === 'record'
        ? (CATEGORY_COLORS[cell.category] || CATEGORY_COLORS.meetings)
        : EMPTY_CELL
      roundRectPath(ctx, x, y, band.cell, band.cell, radius)
      ctx.fill()
    }
  }
}

function drawNotes(ctx, layout) {
  const fs = layout.fontSizes
  const notes = layout.blocks.notes
  if (!notes) return

  // 整块卡片
  ctx.fillStyle = notes.fill || 'rgba(255,255,255,0.62)'
  ctx.strokeStyle = notes.stroke || 'rgba(255,92,138,0.18)'
  ctx.lineWidth = layout.scale
  roundRectPath(ctx, notes.x, notes.y, notes.w, notes.h, notes.radius || 0)
  ctx.fill()
  ctx.stroke()

  drawText(ctx, '最近的记录', notes.x + (notes.padX || 0), notes.titleY, {
    size: fs.noteTitle, weight: 800, color: '#ff2e6d', align: 'left'
  })

  for (const it of layout.noteItems) {
    const dotR = it.dotR
    const dotX = it.x + dotR
    const line1Y = it.line1Y

    ctx.fillStyle = it.color
    ctx.beginPath()
    ctx.arc(dotX, line1Y, dotR, 0, Math.PI * 2)
    ctx.fill()

    drawText(ctx, it.date, it.textX, line1Y, {
      size: fs.noteDate, weight: 500, color: '#8a8a8a', align: 'left'
    })

    const dateW = ctx.measureText(it.date).width
    const midX = it.textX + dateW
    ctx.fillStyle = '#c9c9c9'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillText(' · ', midX, line1Y)
    const sepW = ctx.measureText(' · ').width
    drawText(ctx, it.name, midX + sepW, line1Y, {
      size: fs.noteDate, weight: 500, color: it.color, align: 'left'
    })

    const maxW = it.maxTextW
    it.lines.forEach((ln, i) => {
      ctx.font = font(400, fs.noteText)
      const shown = ctx.measureText(ln).width > maxW ? ellipsize(ctx, ln, maxW) : ln
      drawText(ctx, shown, it.textX, it.noteStartY + fs.noteText * 0.5 + i * it.lineH, {
        size: fs.noteText, weight: 400, color: '#333333', align: 'left'
      })
    })
  }
}

function drawFooter(ctx, layout, model) {
  const fs = layout.fontSizes
  const foot = layout.blocks.foot
  const y = foot.y + foot.h / 2
  if (model.startLabel) {
    drawText(ctx, model.startLabel, foot.x, y, {
      size: fs.foot, weight: 400, color: '#8a8a8a', align: 'left'
    })
  }
  drawText(ctx, model.generatedLabel, foot.x + foot.w, y, {
    size: fs.foot, weight: 400, color: '#8a8a8a', align: 'right'
  })
}

/**
 * 在给定 canvas 上绘制整张海报
 * @param {CanvasRenderingContext2D} ctx
 * @param {object} layout
 * @param {object} model
 */
export function drawPoster(ctx, layout, model) {
  const fs = layout.fontSizes
  ctx.clearRect(0, 0, layout.width, layout.height)
  drawBackground(ctx, layout)

  drawText(ctx, model.brand, layout.blocks.brand.cx, layout.blocks.brand.y + layout.blocks.brand.h / 2, {
    size: fs.brand, weight: 600, color: '#ff5c8a', letterSpacing: fs.brand * 0.35
  })
  drawText(ctx, model.title, layout.blocks.title.cx, layout.blocks.title.y + layout.blocks.title.h / 2, {
    size: fs.title, weight: 800, color: '#ff2e6d'
  })
  drawText(ctx, model.subtitle, layout.blocks.subtitle.cx, layout.blocks.subtitle.y + layout.blocks.subtitle.h / 2, {
    size: fs.subtitle, weight: 400, color: '#6b6b6b'
  })

  drawHero(ctx, layout, model)
  drawStats(ctx, layout)
  drawLegend(ctx, layout)
  drawHeatmap(ctx, layout)

  if (layout.heatNote) {
    drawText(ctx, layout.heatNote.text, layout.heatNote.cx, layout.heatNote.y + layout.heatNote.h / 2, {
      size: fs.heatNote, weight: 400, color: '#9a9a9a'
    })
  }

  drawNotes(ctx, layout)
  drawFooter(ctx, layout, model)
}
