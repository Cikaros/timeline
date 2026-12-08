// src/export/poster-layout.js
// 纯函数：(width, height, model) → 各块的位置与尺寸（单位：像素/pt 数字）。
// 所有尺寸以 1080 宽为基准，按实际宽度等比缩放，高度不足时按固定顺序降级。

import { wrapText } from './text-wrap.js'

const BASE_WIDTH = 1080
const BASE_MARGIN_RATIO = 0.07

const MIN_GAP_BASE = 14
const COMFORT_GAP_BASE = 28
const MAX_GAP_BASE = 44
const MIN_PITCH_BASE = 11
const MIN_HEAT_BANDS = 1
const MAX_HEAT_BANDS = 4

const HEART_VIEW_RATIO = 33.6 / 36
const COMFORT_HEART_RATIO = 0.36
const MIN_HEART_RATIO = 0.30

const CARD_FILL = 'rgba(255,255,255,0.62)'
const CARD_STROKE = 'rgba(255,92,138,0.18)'

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v))
}

/**
 * @param {number} width
 * @param {number} height
 * @param {object} model - buildPosterModel 的输出
 */
export function computePosterLayout(width, height, model) {
  const s = width / BASE_WIDTH
  const margin = BASE_MARGIN_RATIO * width
  const contentX = margin
  const contentW = width - margin * 2
  const MIN_GAP = MIN_GAP_BASE * s
  const MAX_GAP = MAX_GAP_BASE * s

  const TOP = {
    brand: 20 * s,
    title: 62 * s,
    subtitle: 28 * s,
    stats: 110 * s,
    legend: 30 * s,
    heroCaption: 30 * s,
    heatNote: 24 * s,
    foot: 24 * s,
    bandLabel: 22 * s,
    bandGap: 10 * s
  }

  const noteCardConfig = {
    padX: 24 * s,
    padY: 20 * s,
    radius: 18 * s,
    titleH: 24 * s,
    titleGap: 12 * s,
    line1H: 20 * s,
    lineH: 25 * s,
    itemGap: 12 * s,
    dotR: 5 * s,
    dotGap: 8 * s,
    fill: CARD_FILL,
    stroke: CARD_STROKE
  }

  const statCardConfig = {
    radius: 18 * s,
    gap: 16 * s,
    fill: CARD_FILL,
    stroke: CARD_STROKE
  }

  const noteTextSize = 17 * s
  const noteDateSize = 15 * s
  const noteTitleSize = 20 * s

  const sourceBands = model.yearBands || []
  const extraHiddenYears = model.hiddenYears || 0
  const hasNotes = model.recentNotes.length > 0

  // 备注卡片：每条的行数只取决于文本与宽度，与 pitch/heart/gap 无关，先全部算好；
  // 卡片高度随实际显示的条数变化，求解时按 noteCount 取。
  const noteTextX = contentX + noteCardConfig.padX + noteCardConfig.dotR * 2 + noteCardConfig.dotGap
  const noteMaxW = contentX + contentW - noteCardConfig.padX - noteTextX
  const noteItemsData = model.recentNotes.map(n => {
    const lines = wrapText(n.note, noteMaxW, 2, noteTextSize)
    return { ...n, lines: lines.length ? lines : [''] }
  })
  const maxNoteCount = hasNotes ? Math.min(3, noteItemsData.length) : 0

  function noteCardHeight(count) {
    if (!hasNotes || count <= 0) return 0
    const shown = noteItemsData.slice(0, count)
    const itemsTotal =
      shown.reduce((sum, it) => sum + noteCardConfig.line1H + it.lines.length * noteCardConfig.lineH, 0) +
      noteCardConfig.itemGap * (shown.length - 1)
    return noteCardConfig.padY * 2 + noteCardConfig.titleH + noteCardConfig.titleGap + itemsTotal
  }

  const available = height - margin * 2

  function maxColumns(bandCount) {
    const bands = sourceBands.slice(0, bandCount)
    return bands.reduce((m, b) => Math.max(m, b.columns), 1)
  }

  function naturalPitch(bandCount) {
    return Math.max(contentW / maxColumns(bandCount), MIN_PITCH_BASE * s)
  }

  function geometry(bandCount, pitch, heartRatio, noteCount) {
    const bands = sourceBands.slice(0, bandCount)
    const n = bands.length
    const cellGap = pitch * 0.2
    const gridH = 7 * pitch - cellGap
    const bandH = TOP.bandLabel + gridH
    const bandsTotal = n * bandH + Math.max(0, n - 1) * TOP.bandGap
    const heartW = contentW * heartRatio
    const heartH = heartW * HEART_VIEW_RATIO
    const heroH = heartH + TOP.heroCaption
    const hiddenAfter = sourceBands.length - n + extraHiddenYears
    const heatNoteH = hiddenAfter > 0 ? TOP.heatNote : 0
    const noteH = noteCardHeight(noteCount)
    const S =
      TOP.brand + TOP.title + TOP.subtitle + heroH + TOP.stats + TOP.legend +
      bandsTotal + heatNoteH + noteH + TOP.foot
    const gapCount = 7 + (heatNoteH ? 1 : 0) + (noteH ? 1 : 0)
    return { bandCount, pitch, heartRatio, noteCount, bandH, gridH, cellGap, bandsTotal, heartW, heartH, heroH, hiddenAfter, heatNoteH, noteH, S, gapCount }
  }

  function attempt(bandCount, pitch, heartRatio, noteCount) {
    const g = geometry(bandCount, pitch, heartRatio, noteCount)
    const gapNeeded = (available - g.S) / g.gapCount
    if (gapNeeded >= MIN_GAP) return { ...g, gap: clamp(gapNeeded, MIN_GAP, MAX_GAP) }
    return null
  }

  const bandMax = Math.min(sourceBands.length, MAX_HEAT_BANDS) || MIN_HEAT_BANDS
  const minPitch = MIN_PITCH_BASE * s
  const pitchStep = 0.5 * s

  // 求解顺序：先保年份（bandCount 由多到少），再保备注条数（noteCount 由多到少）；
  // 每一组内部先保心形（0.36→0.30，步长 0.01），再保步距（自然值→下限 11，步长 0.5·s）。
  // 取第一组放得下的即返回，不做“一步跳到下限”的跳跃式降级。
  function solve() {
    for (let bandCount = bandMax; bandCount >= MIN_HEAT_BANDS; bandCount--) {
      const pitchNatural = naturalPitch(bandCount)
      for (let noteCount = maxNoteCount; noteCount >= 0; noteCount--) {
        for (let heart = COMFORT_HEART_RATIO; heart >= MIN_HEART_RATIO - 1e-9; heart -= 0.01) {
          const heartRatio = Math.round(heart * 100) / 100
          for (let pitch = pitchNatural; ; pitch -= pitchStep) {
            const p = Math.max(pitch, minPitch)
            const sol = attempt(bandCount, p, heartRatio, noteCount)
            if (sol) return sol
            if (p <= minPitch + 1e-9) break
          }
        }
      }
    }
    return attempt(MIN_HEAT_BANDS, minPitch, MIN_HEART_RATIO, 0)
  }

  const solution = solve()

  const bandCount = solution.bandCount
  const pitch = solution.pitch
  const heartW = solution.heartW
  const heartH = solution.heartH
  const heroH = solution.heroH
  const hiddenAfter = solution.hiddenAfter
  const heatNoteH = solution.heatNoteH
  const gap = solution.gap
  const shownNoteCount = solution.noteCount
  const noteCardH = solution.noteH
  const shownNoteItems = hasNotes ? noteItemsData.slice(0, shownNoteCount) : []

  const sumHeights = solution.S
  const gapCount = solution.gapCount
  const used = sumHeights + gap * gapCount
  let cursor = margin + Math.max(0, (available - used) / 2)

  const blocks = {}
  const place = (key, blockH) => {
    const block = { x: contentX, y: cursor, w: contentW, h: blockH, cx: contentX + contentW / 2 }
    blocks[key] = block
    cursor += blockH + gap
    return block
  }

  place('brand', TOP.brand)
  place('title', TOP.title)
  place('subtitle', TOP.subtitle)

  const hero = place('hero', heroH)
  hero.heartX = hero.cx - heartW / 2
  hero.heartY = hero.y
  hero.heartW = heartW
  hero.heartH = heartH
  hero.captionY = hero.y + heartH

  const stats = place('stats', TOP.stats)
  const statGap = statCardConfig.gap
  const statW = (contentW - statGap * 2) / 3
  stats.items = model.stats.map((it, i) => ({
    ...it,
    x: contentX + i * (statW + statGap),
    y: stats.y,
    w: statW,
    h: stats.h,
    cx: contentX + i * (statW + statGap) + statW / 2,
    radius: statCardConfig.radius,
    fill: statCardConfig.fill,
    stroke: statCardConfig.stroke
  }))

  const legend = place('legend', TOP.legend)
  const legendGap = 12 * s
  const legendItemW = (contentW - legendGap * (model.categories.length - 1)) / model.categories.length
  legend.items = model.categories.map((c, i) => ({
    ...c,
    x: contentX + i * (legendItemW + legendGap),
    y: legend.y,
    w: legendItemW,
    h: legend.h
  }))

  const bands = sourceBands.slice(0, bandCount)
  const bandsTotal = bands.reduce((sum, _b, i) => sum + solution.bandH + (i > 0 ? TOP.bandGap : 0), 0)
  const heat = place('heatmap', bandsTotal)
  heat.bands = []
  let bandY = heat.y
  for (let i = 0; i < bands.length; i++) {
    const src = bands[i]
    const gridW = src.columns * pitch
    heat.bands.push({
      year: src.year,
      x: contentX,
      y: bandY,
      w: contentW,
      h: solution.bandH,
      gridX: contentX,
      gridY: bandY + TOP.bandLabel,
      gridW,
      gridH: solution.gridH,
      cell: pitch * 0.8,
      cellGap: solution.cellGap,
      pitch,
      columns: src.columns,
      monthLabels: src.monthLabels.filter(ml => ml.month !== 1),
      cells: src.cells
    })
    bandY += solution.bandH + TOP.bandGap
  }

  let heatNote = null
  if (hiddenAfter > 0) {
    heatNote = place('heatNote', TOP.heatNote)
    heatNote.text = `另有 ${hiddenAfter} 年的记录`
  }

  let notes = null
  if (shownNoteCount > 0) {
    notes = place('notes', noteCardH)
    notes.radius = noteCardConfig.radius
    notes.padX = noteCardConfig.padX
    notes.padY = noteCardConfig.padY
    notes.titleH = noteCardConfig.titleH
    notes.fill = noteCardConfig.fill
    notes.stroke = noteCardConfig.stroke
    notes.titleY = notes.y + noteCardConfig.padY + noteCardConfig.titleH / 2
    notes.textX = noteTextX
    notes.maxTextW = noteMaxW
    let itemY = notes.y + noteCardConfig.padY + noteCardConfig.titleH + noteCardConfig.titleGap
    notes.items = shownNoteItems.map(n => {
      const itemH = noteCardConfig.line1H + n.lines.length * noteCardConfig.lineH
      const item = {
        ...n,
        x: contentX + noteCardConfig.padX,
        y: itemY,
        w: contentW - noteCardConfig.padX * 2,
        h: itemH,
        textX: noteTextX,
        maxTextW: noteMaxW,
        line1Y: itemY + noteCardConfig.line1H / 2,
        dotR: noteCardConfig.dotR,
        lineH: noteCardConfig.lineH,
        noteStartY: itemY + noteCardConfig.line1H
      }
      itemY += itemH + noteCardConfig.itemGap
      return item
    })
  }

  const foot = { x: contentX, y: cursor, w: contentW, h: TOP.foot, cx: contentX + contentW / 2 }
  blocks.foot = foot

  return {
    width,
    height,
    scale: s,
    margin,
    contentX,
    contentW,
    gap,
    blocks,
    heatBands: heat.bands,
    statItems: stats.items,
    legendItems: legend.items,
    noteItems: notes ? notes.items : [],
    notes: notes,
    heatNote,
    hiddenYears: hiddenAfter,
    noteCount: shownNoteCount,
    noteCardH,
    noteCardConfig,
    fontSizes: {
      brand: 20 * s,
      title: 54 * s,
      subtitle: 22 * s,
      heroNumber: heartW * 0.46,
      heroUnit: 26 * s,
      heroCaption: 22 * s,
      statValue: 38 * s,
      statLabel: 15 * s,
      legend: 16 * s,
      bandYear: 17 * s,
      bandMonth: 14 * s,
      noteTitle: noteTitleSize,
      noteDate: noteDateSize,
      noteText: noteTextSize,
      heatNote: 15 * s,
      foot: 15 * s
    }
  }
}
