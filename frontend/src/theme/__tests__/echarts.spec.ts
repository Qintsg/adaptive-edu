/**
 * Fluent ECharts 主题工具单元测试。
 *
 * :Project: adaptive-edu
 * :File: echarts.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-18
 */
import {
  getFluentEChartColors,
  getFluentEChartThemeName,
  getFluentProgressColor,
  withAlpha
} from '../echarts'

describe('theme/echarts', () => {
  it('builds ECharts theme colors from Fluent semantic tokens', () => {
    const colors = getFluentEChartColors('dark')

    expect(getFluentEChartThemeName('dark')).toBe('fluent-dark')
    expect(colors.brand).toBe('#115ea3')
    expect(colors.palette).toContain('#54b054')
    expect(getFluentProgressColor(35, 'dark')).toBe('#dc626d')
  })

  it('normalizes alpha colors for chart fills', () => {
    expect(withAlpha('#0f6cbd', 0.24)).toBe('rgba(15, 108, 189, 0.24)')
    expect(withAlpha('rgb(15, 108, 189)', 0.5)).toBe('rgba(15, 108, 189, 0.5)')
    expect(withAlpha('rgba(15, 108, 189, 0.1)', 0.8)).toBe('rgba(15, 108, 189, 0.8)')
  })
})
