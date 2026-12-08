// src/export/pdf-writer.js
// 纯函数：把一张 JPEG 的字节与页面尺寸写成合法的 PDF 1.4 字节流。
// 结构：catalog / pages / page / image XObject (DCTDecode) / content stream / info，
// 并生成 byte-accurate 的 xref 表与 startxref。

const encoder = new TextEncoder()

function encode(str) {
  return encoder.encode(str)
}

function push(chunks, bytes) {
  chunks.push(bytes)
  return bytes.length
}

// PDF 数字：整数不带小数点，浮点保持原样（点号是 PDF 合法的小数分隔符）
function num(n) {
  const v = Number(n)
  if (!Number.isFinite(v)) throw new Error(`invalid PDF number: ${n}`)
  return Number.isInteger(v) ? String(v) : String(v)
}

function padOffset(n) {
  return String(n).padStart(10, '0')
}

/**
 * @param {object} options
 * @param {Uint8Array|ArrayBuffer} options.jpegBytes - JPEG 图像字节
 * @param {number} options.pageWidth - 页面宽（pt）
 * @param {number} options.pageHeight - 页面高（pt）
 * @param {number} options.pixelWidth - 位图像素宽
 * @param {number} options.pixelHeight - 位图像素高
 * @param {string} [options.producer]
 * @param {string} [options.creationDate] - D:YYYYMMDDHHmmSSZ 格式；缺省按当前时间生成
 * @returns {Uint8Array}
 */
export function buildPdf({
  jpegBytes,
  pageWidth,
  pageHeight,
  pixelWidth,
  pixelHeight,
  producer = 'Timeline',
  creationDate
}) {
  const jpeg = jpegBytes instanceof Uint8Array ? jpegBytes : new Uint8Array(jpegBytes)

  if (!creationDate) {
    const d = new Date()
    const z = (v, p = 2) => String(v).padStart(p, '0')
    creationDate = `D:${d.getUTCFullYear()}${z(d.getUTCMonth() + 1)}${z(d.getUTCDate())}` +
      `${z(d.getUTCHours())}${z(d.getUTCMinutes())}${z(d.getUTCSeconds())}Z`
  }

  const chunks = []
  let length = 0
  const emit = (bytes) => {
    length += push(chunks, bytes)
  }

  const offsets = []
  const beginObj = (id) => {
    offsets[id] = length
  }

  // 头部 + 二进制标记注释
  emit(encode('%PDF-1.4\n'))
  emit(new Uint8Array([0x25, 0xE2, 0xE3, 0xCF, 0xD3, 0x0A]))

  // 1: Catalog
  beginObj(1)
  emit(encode('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n'))

  // 2: Pages
  beginObj(2)
  emit(encode('2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n'))

  // 3: Page
  beginObj(3)
  emit(encode(
    '3 0 obj\n' +
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(pageWidth)} ${num(pageHeight)}] ` +
    '/Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\n' +
    'endobj\n'
  ))

  // 4: Image XObject (JPEG)
  beginObj(4)
  emit(encode(
    '4 0 obj\n' +
    `<< /Type /XObject /Subtype /Image /Width ${pixelWidth} /Height ${pixelHeight} ` +
    `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\n` +
    'stream\n'
  ))
  emit(jpeg)
  emit(encode('\nendstream\nendobj\n'))

  // 5: Content stream —— 满版绘制图像
  const content = `q\n${num(pageWidth)} 0 0 ${num(pageHeight)} 0 0 cm\n/Im0 Do\nQ\n`
  const contentBytes = encode(content)
  beginObj(5)
  emit(encode(`5 0 obj\n<< /Length ${contentBytes.length} >>\nstream\n`))
  emit(contentBytes)
  emit(encode('endstream\nendobj\n'))

  // 6: Info
  beginObj(6)
  emit(encode(
    '6 0 obj\n' +
    `<< /Producer (${producer}) /CreationDate (${creationDate}) >>\n` +
    'endobj\n'
  ))

  // xref
  const xrefOffset = length
  const count = offsets.length // 0..n
  let xref = `xref\n0 ${count}\n0000000000 65535 f \n`
  for (let i = 1; i < count; i++) {
    xref += `${padOffset(offsets[i] || 0)} 00000 n \n`
  }
  emit(encode(xref))

  emit(encode(`trailer\n<< /Size ${count} /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`))

  const out = new Uint8Array(length)
  let pos = 0
  for (const c of chunks) {
    out.set(c, pos)
    pos += c.length
  }
  return out
}
