import { describe, expect, test } from 'bun:test'
import { wrapText, estimateTextWidth } from './text-wrap.js'

const NO_START = '，。！？、；：）」』,.;!?:)]}'
const NO_END = '（「『([{'

describe('wrapText', () => {
  test('不在英文单词或数字中间断开', () => {
    const lines = wrapText('candy apple 20250101', 60, 5, 10)
    const words = ['candy', 'apple', '20250101']
    for (const line of lines) {
      for (const part of line.split(' ').filter(Boolean)) {
        expect(words).toContain(part)
      }
    }
    // 数字整体出现在某一行
    expect(lines.some(l => l.includes('20250101'))).toBe(true)
  })

  test('超宽的单个数字不拆分，整段保留', () => {
    const lines = wrapText('202501011234', 30, 5, 10)
    expect(lines.join('')).toContain('202501011234')
    for (const line of lines) {
      expect(/^\d*$/.test(line)).toBe(true)
    }
  })

  test('行首不出现句读标点', () => {
    // maxWidth=25 => 每行 2 个全角字符；“。”若不处理会落到第二行行首
    const lines = wrapText('你好。世界', 25, 5, 10)
    for (const line of lines) {
      expect(NO_START.includes(line[0])).toBe(false)
    }
    expect(lines[0]).toBe('你好。')
  })

  test('行尾不出现开引号/开括号', () => {
    // 若不把“（”挪到下一行，第一行会以“（”结尾
    const lines = wrapText('a（b', 18, 5, 10)
    for (const line of lines) {
      expect(NO_END.includes(line[line.length - 1])).toBe(false)
    }
    expect(lines[0]).toBe('a')
  })

  test('超过最大行数时以省略号结尾', () => {
    const lines = wrapText('这是一段很长的中文备注内容用于测试折行', 30, 2, 10)
    expect(lines.length).toBe(2)
    expect(lines[1].endsWith('…')).toBe(true)
  })

  test('空文本返回空数组', () => {
    expect(wrapText('', 100, 2, 10)).toEqual([])
    expect(wrapText('   ', 100, 2, 10)).toEqual([])
  })

  test('短文本单行且不加省略号', () => {
    const lines = wrapText('你好', 100, 2, 10)
    expect(lines).toEqual(['你好'])
  })

  test('估宽：全角按 1.0、半角按 0.6', () => {
    expect(estimateTextWidth('中', 10)).toBe(10)
    expect(estimateTextWidth('a', 10)).toBeCloseTo(6, 5)
    expect(estimateTextWidth('11', 10)).toBeCloseTo(12, 5)
  })
})
