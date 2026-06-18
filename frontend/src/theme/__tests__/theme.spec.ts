/**
 * Fluent 主题 token 单元测试。
 *
 * :Project: adaptive-edu
 * :File: theme.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import { buildFluentCssVars } from '../css-vars'
import {
  getFluentEChartColors,
  getFluentEChartThemeName,
  getFluentProgressColor,
  withAlpha
} from '../echarts'
import { getFluentTokens } from '../fluent-tokens'
import { buildNaiveThemeOverrides } from '../naive'

function parseHexColor(hex: string): [number, number, number] {
  const normalized = hex.replace('#', '')
  return [
    Number.parseInt(normalized.slice(0, 2), 16),
    Number.parseInt(normalized.slice(2, 4), 16),
    Number.parseInt(normalized.slice(4, 6), 16)
  ]
}

function relativeLuminance(hex: string): number {
  const [red, green, blue] = parseHexColor(hex).map((channel) => {
    const srgb = channel / 255
    return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4
  })
  return (0.2126 * red) + (0.7152 * green) + (0.0722 * blue)
}

function contrastRatio(foreground: string, background: string): number {
  const lighter = Math.max(relativeLuminance(foreground), relativeLuminance(background))
  const darker = Math.min(relativeLuminance(foreground), relativeLuminance(background))
  return (lighter + 0.05) / (darker + 0.05)
}

describe('theme/fluent-tokens', () => {
  it('exposes distinct light and dark semantic colors', () => {
    expect(getFluentTokens('light').color.colorNeutralBackgroundCanvas).toBe('#f6f8fb')
    expect(getFluentTokens('dark').color.colorNeutralBackgroundCanvas).toBe('#141414')
  })

  it('builds Naive UI overrides from semantic tokens', () => {
    const darkOverrides = buildNaiveThemeOverrides('dark')
    expect(darkOverrides.common?.primaryColor).toBe('#115ea3')
    expect(darkOverrides.common?.bodyColor).toBe('#141414')
    expect(darkOverrides.Menu?.itemTextColorActive).toBe('#479ef5')
  })

  it('maps semantic tokens to Fluent CSS variables and legacy aliases', () => {
    const vars = buildFluentCssVars('light')
    expect(vars['--fl-color-brand-background']).toBe('#0f6cbd')
    expect(vars['--primary-color']).toBe('#0f6cbd')
    expect(vars['--radius-base']).toBe('12px')
  })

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

  it('keeps dark secondary text above WCAG AA contrast on the canvas', () => {
    const darkColors = getFluentTokens('dark').color
    expect(contrastRatio(
      darkColors.colorNeutralForeground3,
      darkColors.colorNeutralBackgroundCanvas
    )).toBeGreaterThanOrEqual(4.5)
  })
})
