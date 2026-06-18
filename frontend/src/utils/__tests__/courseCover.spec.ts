/**
 * 课程封面工具单元测试。
 *
 * :Project: adaptive-edu
 * :File: courseCover.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import { generateCoverStyle, getGeometricDecorations } from '../courseCover'

describe('utils/courseCover', () => {
  it('generates deterministic cover style for the same course', () => {
    expect(generateCoverStyle(1, '大数据技术')).toEqual(generateCoverStyle(1, '大数据技术'))
  })

  it('includes pattern and gradient backgrounds', () => {
    const style = generateCoverStyle(2, '人工智能')
    expect(String(style.background)).toContain('url("data:image/svg+xml')
    expect(String(style.background)).toContain('linear-gradient')
    expect(style.backgroundBlendMode).toBe('overlay')
  })

  it('keeps cover layout stable', () => {
    const style = generateCoverStyle('not-number', '')
    expect(style.display).toBe('flex')
    expect(style.alignItems).toBe('center')
    expect(style.justifyContent).toBe('center')
    expect(style.overflow).toBe('hidden')
  })

  it('generates deterministic geometric decorations', () => {
    expect(getGeometricDecorations(5)).toEqual(getGeometricDecorations(5))
  })

  it('uses circle radius only for circle decorations', () => {
    expect(getGeometricDecorations(3).borderRadius).toBe('50%')
    expect(getGeometricDecorations(4).borderRadius).toBe('8px')
    expect(getGeometricDecorations(5).borderRadius).toBe('0')
  })
})
