/**
 * CSV 工具单元测试。
 *
 * :Project: adaptive-edu
 * :File: csv.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-17
 */
import { buildCsv, escapeCsvCell, neutralizeCsvFormula } from '../csv'

describe('utils/csv', () => {
  it('neutralizes spreadsheet formula prefixes before escaping', () => {
    const escapedFormulaPrefix = "'"

    expect(escapeCsvCell('=HYPERLINK("x")')).toBe('"\'=HYPERLINK(""x"")"')
    expect(escapeCsvCell('+cmd')).toBe(`"${escapedFormulaPrefix}+cmd"`)
    expect(escapeCsvCell('-1+2')).toBe('"\'-1+2"')
    expect(escapeCsvCell('@SUM(A1:A2)')).toBe('"\'@SUM(A1:A2)"')
    expect(escapeCsvCell('\tSUM(A1:A2)')).toBe('"\'\tSUM(A1:A2)"')
    expect(escapeCsvCell('\rSUM(A1:A2)')).toBe('"\'\rSUM(A1:A2)"')
  })

  it('keeps normal quoting and empty values stable', () => {
    expect(escapeCsvCell('张,同学')).toBe('"张,同学"')
    expect(escapeCsvCell('原因"A"')).toBe('"原因""A"""')
    expect(escapeCsvCell(null)).toBe('""')
    expect(neutralizeCsvFormula('普通文本')).toBe('普通文本')
  })

  it('builds a BOM-prefixed CSV document', () => {
    const csv = buildCsv(['姓名', '备注'], [['张三', '=危险']])

    expect(csv.charCodeAt(0)).toBe(0xfeff)
    expect(csv).toContain('"\'=危险"')
  })
})
