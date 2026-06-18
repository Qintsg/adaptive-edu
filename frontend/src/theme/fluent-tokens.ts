/**
 * Fluent 2 主题 token 源。
 *
 * :Project: adaptive-edu
 * :File: fluent-tokens.ts
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
export type FluentThemeMode = 'light' | 'dark'

export interface FluentSemanticColorTokens {
  colorBrandBackground: string
  colorBrandBackgroundHover: string
  colorBrandBackgroundPressed: string
  colorBrandForeground: string
  colorBrandSubtleBackground: string
  colorNeutralForeground1: string
  colorNeutralForeground2: string
  colorNeutralForeground3: string
  colorNeutralForegroundDisabled: string
  colorNeutralBackgroundCanvas: string
  colorNeutralBackground1: string
  colorNeutralBackground2: string
  colorNeutralBackgroundElevated: string
  colorStroke1: string
  colorStroke2: string
  colorStatusSuccess: string
  colorStatusWarning: string
  colorStatusDanger: string
  colorStatusInfo: string
}

export interface FluentRadiusTokens {
  small: string
  medium: string
  large: string
  round: string
}

export interface FluentShadowTokens {
  light: string
  medium: string
  heavy: string
}

export interface FluentFontTokens {
  family: string
  sizeBase: string
  sizeSmall: string
  sizeLarge: string
}

export interface FluentThemeTokens {
  color: FluentSemanticColorTokens
  radius: FluentRadiusTokens
  shadow: FluentShadowTokens
  font: FluentFontTokens
}

const font: FluentFontTokens = {
  family: 'Inter, "Segoe UI", "Microsoft YaHei", system-ui, -apple-system, BlinkMacSystemFont, sans-serif',
  sizeBase: '14px',
  sizeSmall: '13px',
  sizeLarge: '16px'
}

const radius: FluentRadiusTokens = {
  small: '8px',
  medium: '12px',
  large: '20px',
  round: '999px'
}

const lightShadow: FluentShadowTokens = {
  light: '0 8px 24px rgba(0, 0, 0, 0.08)',
  medium: '0 18px 42px rgba(0, 0, 0, 0.1)',
  heavy: '0 26px 60px rgba(0, 0, 0, 0.14)'
}

const darkShadow: FluentShadowTokens = {
  light: '0 8px 24px rgba(0, 0, 0, 0.24)',
  medium: '0 18px 42px rgba(0, 0, 0, 0.34)',
  heavy: '0 26px 60px rgba(0, 0, 0, 0.46)'
}

export const fluentThemeTokens = {
  light: {
    color: {
      colorBrandBackground: '#0f6cbd',
      colorBrandBackgroundHover: '#115ea3',
      colorBrandBackgroundPressed: '#0f548c',
      colorBrandForeground: '#0f6cbd',
      colorBrandSubtleBackground: 'rgba(15, 108, 189, 0.10)',
      colorNeutralForeground1: '#242424',
      colorNeutralForeground2: '#424242',
      colorNeutralForeground3: '#616161',
      colorNeutralForegroundDisabled: '#bdbdbd',
      colorNeutralBackgroundCanvas: '#f6f8fb',
      colorNeutralBackground1: '#ffffff',
      colorNeutralBackground2: '#fafafa',
      colorNeutralBackgroundElevated: 'rgba(255, 255, 255, 0.94)',
      colorStroke1: 'rgba(0, 0, 0, 0.08)',
      colorStroke2: 'rgba(0, 0, 0, 0.14)',
      colorStatusSuccess: '#107c10',
      colorStatusWarning: '#986f0b',
      colorStatusDanger: '#d13438',
      colorStatusInfo: '#616161'
    },
    radius,
    shadow: lightShadow,
    font
  },
  dark: {
    color: {
      colorBrandBackground: '#115ea3',
      colorBrandBackgroundHover: '#0f6cbd',
      colorBrandBackgroundPressed: '#0c3b5e',
      colorBrandForeground: '#479ef5',
      colorBrandSubtleBackground: 'rgba(71, 158, 245, 0.14)',
      colorNeutralForeground1: '#ffffff',
      colorNeutralForeground2: '#d6d6d6',
      colorNeutralForeground3: '#adadad',
      colorNeutralForegroundDisabled: '#5c5c5c',
      colorNeutralBackgroundCanvas: '#141414',
      colorNeutralBackground1: '#292929',
      colorNeutralBackground2: '#1f1f1f',
      colorNeutralBackgroundElevated: 'rgba(41, 41, 41, 0.94)',
      colorStroke1: 'rgba(255, 255, 255, 0.09)',
      colorStroke2: 'rgba(255, 255, 255, 0.16)',
      colorStatusSuccess: '#54b054',
      colorStatusWarning: '#faa06b',
      colorStatusDanger: '#dc626d',
      colorStatusInfo: '#d6d6d6'
    },
    radius,
    shadow: darkShadow,
    font
  }
} as const satisfies Record<FluentThemeMode, FluentThemeTokens>

export const fluentTokens = fluentThemeTokens.light

export function getFluentTokens(mode: FluentThemeMode): FluentThemeTokens {
  return fluentThemeTokens[mode]
}
