// src/export/export.js
// 对外的两个导出函数（PNG Blob、PDF Blob）与下载工具。
// 纯逻辑在 poster-model / poster-layout / pdf-writer 中；这里只做画布与下载。

import { buildPosterModel } from './poster-model.js'
import { computePosterLayout } from './poster-layout.js'
import { drawPoster } from './poster-draw.js'
import { buildPdf } from './pdf-writer.js'
import { toDisplayDate } from '../utils/dateParser.js'

export const PNG_WIDTH = 1080
export const PNG_HEIGHT = 1440

export const PDF_PAGE_WIDTH = 595.28
export const PDF_PAGE_HEIGHT = 841.89
export const PDF_RASTER_WIDTH = 2480
export const PDF_RASTER_HEIGHT = 3508
export const PDF_JPEG_QUALITY = 0.9

function createCanvas(width, height) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('无法获取画布上下文')
  return { canvas, ctx }
}

function renderCanvas(width, height, model) {
  const { canvas, ctx } = createCanvas(width, height)
  const layout = computePosterLayout(width, height, model)
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  drawPoster(ctx, layout, model)
  return { canvas, layout }
}

function canvasToBlob(canvas, type, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (blob) resolve(blob)
      else reject(new Error('画布导出失败'))
    }, type, quality)
  })
}

function todayLabel() {
  const d = toDisplayDate()
  const z = v => String(v).padStart(2, '0')
  return `${d.getUTCFullYear()}-${z(d.getUTCMonth() + 1)}-${z(d.getUTCDate())}`
}

/**
 * 生成分享用的 PNG Blob（1080×1440）
 */
export async function exportPosterPng(model) {
  const { canvas } = renderCanvas(PNG_WIDTH, PNG_HEIGHT, model)
  return canvasToBlob(canvas, 'image/png')
}

/**
 * 生成一页 A4 的 PDF Blob。海报以 300 DPI（2480×3508）渲染为 JPEG 嵌入。
 */
export async function exportPosterPdf(model) {
  const { canvas } = renderCanvas(PDF_RASTER_WIDTH, PDF_RASTER_HEIGHT, model)
  const jpegBlob = await canvasToBlob(canvas, 'image/jpeg', PDF_JPEG_QUALITY)
  const jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer())
  const pdfBytes = buildPdf({
    jpegBytes,
    pageWidth: PDF_PAGE_WIDTH,
    pageHeight: PDF_PAGE_HEIGHT,
    pixelWidth: PDF_RASTER_WIDTH,
    pixelHeight: PDF_RASTER_HEIGHT
  })
  return new Blob([pdfBytes], { type: 'application/pdf' })
}

/**
 * Blob → 临时 object URL → 带 download 属性的 a → click → revoke
 */
export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.rel = 'noopener'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/**
 * 便捷入口：直接从 { meetings, firstMeetingDate } 导出并下载
 * @param {'png'|'pdf'} kind
 * @param {object} data
 */
export async function exportPoster(kind, data) {
  const model = buildPosterModel(data, toDisplayDate())
  const dateLabel = todayLabel()
  if (kind === 'png') {
    const blob = await exportPosterPng(model)
    downloadBlob(blob, `timeline-${dateLabel}.png`)
    return blob
  }
  if (kind === 'pdf') {
    const blob = await exportPosterPdf(model)
    downloadBlob(blob, `timeline-${dateLabel}.pdf`)
    return blob
  }
  throw new Error(`未知的导出类型: ${kind}`)
}
