import { describe, expect, test } from 'bun:test'
import { buildPdf } from './pdf-writer.js'

// 伪造的 JPEG 字节；pdf-writer 不校验图像内容，只把它们原样嵌入
const FAKE_JPEG = new Uint8Array([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46, 0xFF, 0xD9])

function bytesToString(bytes) {
  let s = ''
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i])
  return s
}

function makePdf(overrides = {}) {
  return buildPdf({
    jpegBytes: FAKE_JPEG,
    pageWidth: 595.28,
    pageHeight: 841.89,
    pixelWidth: 2480,
    pixelHeight: 3508,
    creationDate: 'D:20261207000000Z',
    ...overrides
  })
}

function parseXref(str, xrefOffset) {
  const section = str.slice(xrefOffset)
  const header = section.match(/^xref\n0 (\d+)\n/)
  expect(header).toBeTruthy()
  const count = Number(header[1])
  const body = section.slice(header[0].length)
  const entries = []
  for (let i = 0; i < count; i++) {
    const line = body.slice(i * 20, i * 20 + 20)
    entries.push({
      offset: Number(line.slice(0, 10)),
      type: line.slice(17, 18)
    })
  }
  return { count, entries }
}

describe('buildPdf', () => {
  test('以 %PDF- 开头、以 %%EOF 结尾', () => {
    const bytes = makePdf()
    const str = bytesToString(bytes)
    expect(str.startsWith('%PDF-1.4')).toBe(true)
    expect(str.endsWith('%%EOF\n')).toBe(true)
  })

  test('startxref 指向 xref 表', () => {
    const bytes = makePdf()
    const str = bytesToString(bytes)
    const marker = str.lastIndexOf('startxref\n')
    expect(marker).toBeGreaterThan(-1)
    const numStr = str.slice(marker + 'startxref\n'.length).split('\n')[0]
    const offset = Number(numStr)
    expect(Number.isInteger(offset)).toBe(true)
    expect(str.slice(offset, offset + 4)).toBe('xref')
  })

  test('xref 中每个偏移都对应到正确的对象', () => {
    const bytes = makePdf()
    const str = bytesToString(bytes)
    const marker = str.lastIndexOf('startxref\n')
    const xrefOffset = Number(str.slice(marker + 'startxref\n'.length).split('\n')[0])
    const { count, entries } = parseXref(str, xrefOffset)

    expect(count).toBe(7) // 0 号自由项 + 6 个对象
    expect(entries[0].type).toBe('f')
    for (let i = 1; i < count; i++) {
      expect(entries[i].type).toBe('n')
      expect(str.slice(entries[i].offset, entries[i].offset + `${i} 0 obj`.length))
        .toBe(`${i} 0 obj`)
    }
  })

  test('页面尺寸与图像尺寸正确', () => {
    const bytes = makePdf()
    const str = bytesToString(bytes)
    expect(str).toContain('/MediaBox [0 0 595.28 841.89]')
    expect(str).toContain('/Width 2480 /Height 3508')
    expect(str).toContain('/Filter /DCTDecode')
  })

  test('嵌入的 JPEG 字节原样保留', () => {
    const bytes = makePdf()
    const str = bytesToString(bytes)
    const start = str.indexOf('stream\n') + 'stream\n'.length
    const embedded = bytes.slice(start, start + FAKE_JPEG.length)
    expect(Array.from(embedded)).toEqual(Array.from(FAKE_JPEG))
    // stream 长度与 /Length 声明一致
    const m = str.match(/4 0 obj\n<<[^>]*\/Length (\d+) >>/)
    expect(Number(m[1])).toBe(FAKE_JPEG.length)
  })

  test('包含 catalog / pages / page / info 结构', () => {
    const str = bytesToString(makePdf())
    expect(str).toContain('/Type /Catalog')
    expect(str).toContain('/Type /Pages')
    expect(str).toContain('/Type /Page')
    expect(str).toContain('/Type /XObject /Subtype /Image')
    expect(str).toContain('/Producer')
    expect(str).toContain('/CreationDate (D:20261207000000Z)')
  })
})
