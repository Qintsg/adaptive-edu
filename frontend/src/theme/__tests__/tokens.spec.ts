/**
 * Fluent 主题 token 与 Naive 覆盖单元测试。
 *
 * :Project: adaptive-edu
 * :File: tokens.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-18
 */
import { buildFluentCssVars } from '../css-vars'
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

describe('theme/tokens', () => {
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
    expect(vars['--fl-color-brand-foreground-1']).toBe('#0f6cbd')
    expect(vars['--fl-color-neutral-background-3']).toBe('rgba(255, 255, 255, 0.94)')
    expect(vars['--fl-color-status-warning-border']).toBe('#986f0b')
    expect(vars['--primary-color']).toBe('#0f6cbd')
    expect(vars['--radius-base']).toBe('12px')
  })

  it('keeps dark secondary text above WCAG AA contrast on the canvas', () => {
    const darkColors = getFluentTokens('dark').color

    expect(contrastRatio(
      darkColors.colorNeutralForeground3,
      darkColors.colorNeutralBackgroundCanvas
    )).toBeGreaterThanOrEqual(4.5)
  })
})
