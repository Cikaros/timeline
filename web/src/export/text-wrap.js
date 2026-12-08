// src/export/text-wrap.js
// 纯函数：按估算字宽把文本折成若干行，不依赖 canvas。
// 字符宽度估算：码点 ≥ 0x2E80 视为全角（1.0 倍字号），其它（拉丁字母、数字、标点、空格）视为 0.6 倍字号。
// 规则：中日韩文字按字符断行；连续的字母/数字作为一个整体不拆开；
// 行首不出现 ，。！？、；：）」』；行尾不出现 （「『；超出最大行数时最后一行以省略号结尾。

const CJK_MIN = 0x2e80
const FULL_RATIO = 1.0
const NARROW_RATIO = 0.6
const ELLIPSIS = '…'

const NO_LINE_START = new Set([
  '，', '。', '！', '？', '、', '；', '：', '）', '」', '』',
  ',', '.', '!', '?', ';', ':', ')', ']', '}'
])
const NO_LINE_END = new Set(['（', '「', '『', '(', '[', '{'])

function codePointWidth(cp) {
  return cp >= CJK_MIN ? FULL_RATIO : NARROW_RATIO
}

/**
 * 用估算表计算文本宽度。
 * @param {string} text
 * @param {number} fontSize
 */
export function estimateTextWidth(text, fontSize) {
  let units = 0
  for (const ch of String(text)) units += codePointWidth(ch.codePointAt(0))
  return units * fontSize
}

function isWordChar(cp) {
  return (cp >= 0x30 && cp <= 0x39) || (cp >= 0x41 && cp <= 0x5a) || (cp >= 0x61 && cp <= 0x7a)
}

function isSpace(ch) {
  return ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r' || ch === '\f' || ch === '\v'
}

// 切分为 token：全角字符单独成 token；连续的字母/数字成词；空白与其它 ASCII 标点单独成 token。
function tokenize(text) {
  const tokens = []
  let buf = ''
  for (const ch of text) {
    const cp = ch.codePointAt(0)
    if (cp >= CJK_MIN) {
      if (buf) { tokens.push(buf); buf = '' }
      tokens.push(ch)
    } else if (isSpace(ch)) {
      if (buf) { tokens.push(buf); buf = '' }
      tokens.push(' ')
    } else if (isWordChar(cp)) {
      buf += ch
    } else {
      if (buf) { tokens.push(buf); buf = '' }
      tokens.push(ch)
    }
  }
  if (buf) tokens.push(buf)
  return tokens
}

function joinTokens(tokens) {
  return tokens.join('').replace(/\s+$/, '')
}

// 用估算宽度截断并加省略号
function estimateEllipsize(text, maxWidth, fontSize) {
  if (estimateTextWidth(text, fontSize) <= maxWidth) return text
  const chars = Array.from(text)
  let lo = 0
  let hi = chars.length
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2)
    const candidate = chars.slice(0, mid).join('') + ELLIPSIS
    if (estimateTextWidth(candidate, fontSize) <= maxWidth) lo = mid
    else hi = mid - 1
  }
  return chars.slice(0, lo).join('') + ELLIPSIS
}

/**
 * 折行。
 * @param {string} text
 * @param {number} maxWidth - 每行可用宽度
 * @param {number} maxLines - 最多行数
 * @param {number} fontSize - 字号（用于估算字宽）
 * @returns {string[]}
 */
export function wrapText(text, maxWidth, maxLines, fontSize) {
  const source = typeof text === 'string' ? text : ''
  const max = Math.max(1, Math.floor(maxLines || 1))
  if (!source.trim() || maxWidth <= 0) return []

  const tokens = tokenize(source)
  const lines = []
  let cur = []
  let curW = 0
  let i = 0

  while (i < tokens.length) {
    if (lines.length >= max) break
    const tok = tokens[i]
    const tw = estimateTextWidth(tok, fontSize)

    if (cur.length === 0) {
      if (!tok.trim()) { i += 1; continue }
      cur.push(tok); curW = tw; i += 1
      continue
    }
    if (curW + tw <= maxWidth) {
      cur.push(tok); curW += tw; i += 1
      continue
    }

    // 放不下：若该 token 不能出现在行首，则强行并入当前行
    if (NO_LINE_START.has(tok)) {
      cur.push(tok); curW += tw; i += 1
      continue
    }
    // 若当前行末尾是不能出现在行尾的字符，把它挪到下一行开头
    const last = cur[cur.length - 1]
    if (cur.length > 1 && NO_LINE_END.has(last)) {
      cur.pop()
      lines.push(joinTokens(cur))
      cur = [last]
      curW = estimateTextWidth(last, fontSize)
      continue
    }

    lines.push(joinTokens(cur))
    cur = []
    curW = 0
  }

  if (lines.length < max) {
    if (cur.length) lines.push(joinTokens(cur))
    return lines
  }

  // 行数达到上限，仍有剩余内容：最后一行加省略号
  const remaining = cur.join('') + tokens.slice(i).join('')
  if (remaining.trim()) {
    lines[max - 1] = estimateEllipsize(lines[max - 1] + remaining, maxWidth, fontSize)
  }
  return lines
}
