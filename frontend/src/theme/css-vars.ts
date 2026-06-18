/**
 * Fluent token 到 CSS 变量的映射。
 *
 * :Project: adaptive-edu
 * :File: css-vars.ts
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import {
  getFluentTokens,
  type FluentThemeMode
} from './fluent-tokens'

export type CssVariableMap = Record<`--${string}`, string>

export function buildFluentCssVars(mode: FluentThemeMode): CssVariableMap {
  const tokens = getFluentTokens(mode)
  const { color, radius, shadow, font } = tokens

  return {
    '--fl-color-brand-background': color.colorBrandBackground,
    '--fl-color-brand-background-hover': color.colorBrandBackgroundHover,
    '--fl-color-brand-background-pressed': color.colorBrandBackgroundPressed,
    '--fl-color-brand-background-2': color.colorBrandSubtleBackground,
    '--fl-color-brand-background-3': color.colorBrandSubtleBackground,
    '--fl-color-brand-foreground': color.colorBrandForeground,
    '--fl-color-brand-foreground-1': color.colorBrandForeground,
    '--fl-color-brand-stroke-1': color.colorBrandBackground,
    '--fl-color-brand-subtle-background': color.colorBrandSubtleBackground,
    '--fl-color-neutral-foreground-1': color.colorNeutralForeground1,
    '--fl-color-neutral-foreground-2': color.colorNeutralForeground2,
    '--fl-color-neutral-foreground-3': color.colorNeutralForeground3,
    '--fl-color-neutral-foreground-disabled': color.colorNeutralForegroundDisabled,
    '--fl-color-neutral-background-canvas': color.colorNeutralBackgroundCanvas,
    '--fl-color-neutral-background-1': color.colorNeutralBackground1,
    '--fl-color-neutral-background-2': color.colorNeutralBackground2,
    '--fl-color-neutral-background-3': color.colorNeutralBackgroundElevated,
    '--fl-color-neutral-background-4': color.colorNeutralBackgroundCanvas,
    '--fl-color-neutral-background-elevated': color.colorNeutralBackgroundElevated,
    '--fl-color-stroke-1': color.colorStroke1,
    '--fl-color-stroke-2': color.colorStroke2,
    '--fl-color-neutral-stroke-2': color.colorStroke2,
    '--fl-color-status-success': color.colorStatusSuccess,
    '--fl-color-status-success-background-3': mode === 'dark'
      ? 'rgba(84, 176, 84, 0.18)'
      : 'rgba(16, 124, 16, 0.12)',
    '--fl-color-status-warning': color.colorStatusWarning,
    '--fl-color-status-warning-border': color.colorStatusWarning,
    '--fl-color-status-danger': color.colorStatusDanger,
    '--fl-color-status-info': color.colorStatusInfo,
    '--fl-radius-small': radius.small,
    '--fl-radius-medium': radius.medium,
    '--fl-radius-large': radius.large,
    '--fl-radius-round': radius.round,
    '--fl-shadow-light': shadow.light,
    '--fl-shadow-medium': shadow.medium,
    '--fl-shadow-heavy': shadow.heavy,
    '--fl-font-family': font.family,
    '--fl-font-size-base': font.sizeBase,
    '--fl-font-size-small': font.sizeSmall,
    '--fl-font-size-large': font.sizeLarge,
    '--primary-color': color.colorBrandBackground,
    '--primary-light': color.colorBrandForeground,
    '--primary-dark': color.colorBrandBackgroundHover,
    '--accent-color': color.colorBrandSubtleBackground,
    '--success-color': color.colorStatusSuccess,
    '--warning-color': color.colorStatusWarning,
    '--danger-color': color.colorStatusDanger,
    '--info-color': color.colorStatusInfo,
    '--text-primary': color.colorNeutralForeground1,
    '--text-regular': color.colorNeutralForeground1,
    '--text-secondary': color.colorNeutralForeground2,
    '--text-placeholder': color.colorNeutralForeground3,
    '--border-color': color.colorStroke1,
    '--border-light': color.colorStroke1,
    '--border-lighter': color.colorStroke1,
    '--bg-color': color.colorNeutralBackground1,
    '--bg-card': color.colorNeutralBackground1,
    '--bg-hover': color.colorBrandSubtleBackground,
    '--bg-soft': color.colorNeutralBackgroundElevated,
    '--bg-soft-alt': color.colorNeutralBackground2,
    '--bg-elevated': color.colorNeutralBackgroundElevated,
    '--radius-small': radius.small,
    '--radius-base': radius.medium,
    '--radius-large': radius.large,
    '--radius-round': radius.round,
    '--shadow-light': shadow.light,
    '--shadow-medium': shadow.medium,
    '--shadow-heavy': shadow.heavy
  }
}

export function applyFluentCssVars(target: HTMLElement, mode: FluentThemeMode): void {
  const variables = buildFluentCssVars(mode)
  Object.entries(variables).forEach(([name, value]) => {
    target.style.setProperty(name, value)
  })
}
