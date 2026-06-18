/**
 * ECharts 的 Fluent 2 主题适配。
 *
 * :Project: adaptive-edu
 * :File: echarts.ts
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import { registerTheme } from 'echarts/core'

import {
  getFluentTokens,
  type FluentThemeMode
} from './fluent-tokens'

export interface FluentEChartColors {
  background: string
  brand: string
  success: string
  warning: string
  danger: string
  info: string
  textPrimary: string
  textSecondary: string
  textMuted: string
  border: string
  splitLine: string
  tooltipBackground: string
  tooltipBorder: string
  itemBorder: string
  palette: string[]
}

type FluentEChartTheme = Record<string, unknown>

const themeNames = {
  light: 'fluent-light',
  dark: 'fluent-dark'
} as const satisfies Record<FluentThemeMode, string>

let themesRegistered = false

/**
 * 从目标样式中读取 CSS 变量，缺失时使用语义 token 回退值。
 *
 * :param styles: 目标元素的计算样式。
 * :param name: CSS 变量名。
 * :param fallbackValue: 变量缺失时使用的默认值。
 * :returns: 可直接传给 ECharts 的颜色字符串。
 */
function readCssVariable(styles: CSSStyleDeclaration | null, name: string, fallbackValue: string): string {
  const value = styles?.getPropertyValue(name).trim()
  return value || fallbackValue
}

/**
 * 将常见颜色格式转换为带透明度的 rgba 颜色。
 *
 * :param colorValue: 原始颜色值。
 * :param alpha: 目标透明度。
 * :returns: 归一化后的颜色值。
 */
export function withAlpha(colorValue: string, alpha: number): string {
  const color = colorValue.trim()
  const normalizedAlpha = Math.max(0, Math.min(1, alpha))

  if (/^#[\da-f]{6}$/i.test(color)) {
    const red = Number.parseInt(color.slice(1, 3), 16)
    const green = Number.parseInt(color.slice(3, 5), 16)
    const blue = Number.parseInt(color.slice(5, 7), 16)
    return `rgba(${red}, ${green}, ${blue}, ${normalizedAlpha})`
  }

  if (/^rgb\(/i.test(color)) {
    return color.replace(/^rgb\(/i, 'rgba(').replace(/\)$/, `, ${normalizedAlpha})`)
  }

  if (/^rgba\(/i.test(color)) {
    return color.replace(/,\s*[\d.]+\)$/, `, ${normalizedAlpha})`)
  }

  return color
}

/**
 * 获取当前 Fluent 模式对应的 ECharts 主题名。
 *
 * :param mode: Fluent 主题模式。
 * :returns: 已注册的 ECharts 主题名。
 */
export function getFluentEChartThemeName(mode: FluentThemeMode): string {
  return themeNames[mode]
}

/**
 * 从 Fluent token 与当前 CSS 变量中构建图表颜色。
 *
 * :param mode: Fluent 主题模式。
 * :param targetElement: 可选的图表容器，用于读取局部 CSS 变量。
 * :returns: 图表可直接消费的颜色集合。
 */
export function getFluentEChartColors(
  mode: FluentThemeMode,
  targetElement?: Element | null
): FluentEChartColors {
  const tokens = getFluentTokens(mode)
  const { color } = tokens
  const styles = typeof window === 'undefined'
    ? null
    : window.getComputedStyle(targetElement || document.documentElement)

  const brand = readCssVariable(styles, '--fl-color-brand-background', color.colorBrandBackground)
  const success = readCssVariable(styles, '--fl-color-status-success', color.colorStatusSuccess)
  const warning = readCssVariable(styles, '--fl-color-status-warning', color.colorStatusWarning)
  const danger = readCssVariable(styles, '--fl-color-status-danger', color.colorStatusDanger)
  const info = readCssVariable(styles, '--fl-color-status-info', color.colorStatusInfo)
  const textPrimary = readCssVariable(styles, '--fl-color-neutral-foreground-1', color.colorNeutralForeground1)
  const textSecondary = readCssVariable(styles, '--fl-color-neutral-foreground-2', color.colorNeutralForeground2)
  const textMuted = readCssVariable(styles, '--fl-color-neutral-foreground-3', color.colorNeutralForeground3)
  const border = readCssVariable(styles, '--fl-color-stroke-1', color.colorStroke1)
  const tooltipBackground = readCssVariable(
    styles,
    '--fl-color-neutral-background-elevated',
    color.colorNeutralBackgroundElevated
  )

  return {
    background: 'transparent',
    brand,
    success,
    warning,
    danger,
    info,
    textPrimary,
    textSecondary,
    textMuted,
    border,
    splitLine: mode === 'dark' ? 'rgba(255, 255, 255, 0.12)' : 'rgba(0, 0, 0, 0.08)',
    tooltipBackground,
    tooltipBorder: readCssVariable(styles, '--fl-color-stroke-2', color.colorStroke2),
    itemBorder: mode === 'dark' ? color.colorNeutralBackground1 : '#ffffff',
    palette: [
      brand,
      success,
      warning,
      danger,
      info,
      color.colorBrandForeground,
      withAlpha(success, mode === 'dark' ? 0.86 : 0.74),
      withAlpha(warning, mode === 'dark' ? 0.86 : 0.74)
    ]
  }
}

/**
 * 按百分比分数映射 Fluent 状态色。
 *
 * :param scoreValue: 百分比分数。
 * :param mode: Fluent 主题模式。
 * :param targetElement: 可选的图表容器。
 * :returns: 对应的状态色。
 */
export function getFluentProgressColor(
  scoreValue: number,
  mode: FluentThemeMode,
  targetElement?: Element | null
): string {
  const colors = getFluentEChartColors(mode, targetElement)
  if (scoreValue >= 80) return colors.success
  if (scoreValue >= 60) return colors.brand
  if (scoreValue >= 40) return colors.warning
  return colors.danger
}

/**
 * 构建 ECharts 主题对象。
 *
 * :param mode: Fluent 主题模式。
 * :returns: ECharts registerTheme 可消费的主题对象。
 */
export function buildFluentEChartTheme(mode: FluentThemeMode): FluentEChartTheme {
  const tokens = getFluentTokens(mode)
  const colors = getFluentEChartColors(mode)

  return {
    color: colors.palette,
    backgroundColor: colors.background,
    textStyle: {
      color: colors.textSecondary,
      fontFamily: tokens.font.family
    },
    title: {
      textStyle: {
        color: colors.textPrimary,
        fontWeight: 600
      },
      subtextStyle: {
        color: colors.textMuted
      }
    },
    legend: {
      textStyle: {
        color: colors.textSecondary
      }
    },
    tooltip: {
      backgroundColor: colors.tooltipBackground,
      borderColor: colors.tooltipBorder,
      textStyle: {
        color: colors.textPrimary
      }
    },
    radar: {
      axisName: {
        color: colors.textSecondary
      },
      splitLine: {
        lineStyle: {
          color: colors.splitLine
        }
      },
      axisLine: {
        lineStyle: {
          color: colors.splitLine
        }
      },
      splitArea: {
        areaStyle: {
          color: [withAlpha(colors.brand, 0.04), withAlpha(colors.brand, 0.08)]
        }
      }
    },
    categoryAxis: {
      axisLine: {
        lineStyle: {
          color: colors.border
        }
      },
      axisTick: {
        lineStyle: {
          color: colors.border
        }
      },
      axisLabel: {
        color: colors.textSecondary
      },
      splitLine: {
        lineStyle: {
          color: colors.splitLine
        }
      }
    },
    valueAxis: {
      axisLine: {
        lineStyle: {
          color: colors.border
        }
      },
      axisTick: {
        lineStyle: {
          color: colors.border
        }
      },
      axisLabel: {
        color: colors.textSecondary
      },
      splitLine: {
        lineStyle: {
          color: colors.splitLine
        }
      }
    }
  }
}

/**
 * 注册亮/暗两套 Fluent ECharts 主题。
 *
 * :returns: 无返回值。
 */
export function registerFluentEChartThemes(): void {
  if (themesRegistered) {
    return
  }

  registerTheme(themeNames.light, buildFluentEChartTheme('light'))
  registerTheme(themeNames.dark, buildFluentEChartTheme('dark'))
  themesRegistered = true
}
