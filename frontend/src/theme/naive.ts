/**
 * Naive UI 主题覆盖生成器。
 *
 * :Project: adaptive-edu
 * :File: naive.ts
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import type { GlobalThemeOverrides } from 'naive-ui'

import {
  getFluentTokens,
  type FluentThemeMode,
  type FluentThemeTokens
} from './fluent-tokens'

function alphaBrand(tokens: FluentThemeTokens, alpha: number): string {
  return tokens.color.colorBrandSubtleBackground.replace(/[\d.]+\)$/, `${alpha})`)
}

function buildCommonOverrides(tokens: FluentThemeTokens): GlobalThemeOverrides['common'] {
  const { color, radius, shadow, font } = tokens
  return {
    fontFamily: font.family,
    fontSize: font.sizeBase,
    primaryColor: color.colorBrandBackground,
    primaryColorHover: color.colorBrandBackgroundHover,
    primaryColorPressed: color.colorBrandBackgroundPressed,
    primaryColorSuppl: color.colorBrandForeground,
    successColor: color.colorStatusSuccess,
    warningColor: color.colorStatusWarning,
    errorColor: color.colorStatusDanger,
    infoColor: color.colorStatusInfo,
    textColorBase: color.colorNeutralForeground1,
    textColor1: color.colorNeutralForeground1,
    textColor2: color.colorNeutralForeground2,
    textColor3: color.colorNeutralForeground3,
    placeholderColor: color.colorNeutralForeground3,
    textColorDisabled: color.colorNeutralForegroundDisabled,
    borderColor: color.colorStroke1,
    dividerColor: color.colorStroke1,
    bodyColor: color.colorNeutralBackgroundCanvas,
    cardColor: color.colorNeutralBackground1,
    modalColor: color.colorNeutralBackground1,
    popoverColor: color.colorNeutralBackgroundElevated,
    tableColor: color.colorNeutralBackground1,
    tableHeaderColor: color.colorNeutralBackground2,
    hoverColor: color.colorBrandSubtleBackground,
    borderRadius: radius.medium,
    borderRadiusSmall: radius.small,
    boxShadow1: shadow.light,
    boxShadow2: shadow.medium,
    boxShadow3: shadow.heavy
  }
}

export function buildNaiveThemeOverrides(mode: FluentThemeMode): GlobalThemeOverrides {
  const tokens = getFluentTokens(mode)
  const { color, radius, shadow } = tokens
  const controlHoverColor = alphaBrand(tokens, mode === 'dark' ? 0.18 : 0.08)
  const controlActiveColor = alphaBrand(tokens, mode === 'dark' ? 0.24 : 0.12)
  const controlFocusShadow = `0 0 0 2px ${alphaBrand(tokens, mode === 'dark' ? 0.36 : 0.24)}`
  const defaultBorder = `1px solid ${color.colorStroke1}`
  const strongBorder = `1px solid ${color.colorStroke2}`

  return {
    common: buildCommonOverrides(tokens),
    Alert: {
      borderRadius: radius.medium,
      border: defaultBorder,
      color: color.colorNeutralBackgroundElevated,
      titleTextColor: color.colorNeutralForeground1,
      contentTextColor: color.colorNeutralForeground2
    },
    Button: {
      borderRadiusMedium: radius.medium,
      borderRadiusLarge: radius.large,
      color: color.colorNeutralBackgroundElevated,
      colorHover: controlHoverColor,
      colorPressed: controlActiveColor,
      colorFocus: controlHoverColor,
      colorPrimary: color.colorBrandBackground,
      colorHoverPrimary: color.colorBrandBackgroundHover,
      colorPressedPrimary: color.colorBrandBackgroundPressed,
      colorFocusPrimary: color.colorBrandBackgroundHover,
      border: defaultBorder,
      borderHover: strongBorder,
      borderPressed: strongBorder,
      borderFocus: strongBorder,
      textColor: color.colorNeutralForeground1,
      textColorHover: color.colorBrandForeground,
      textColorPressed: color.colorBrandBackgroundPressed,
      textColorFocus: color.colorBrandForeground,
      fontWeight: '600',
      paddingMedium: '0 16px'
    },
    Card: {
      borderRadius: radius.large,
      boxShadow: shadow.light,
      paddingMedium: '20px',
      paddingLarge: '24px',
      color: color.colorNeutralBackground1,
      colorEmbedded: color.colorNeutralBackground2,
      colorModal: color.colorNeutralBackground1,
      colorPopover: color.colorNeutralBackgroundElevated,
      borderColor: color.colorStroke1,
      textColor: color.colorNeutralForeground2,
      titleTextColor: color.colorNeutralForeground1,
      titleFontWeight: '700'
    },
    DataTable: {
      thColor: color.colorNeutralBackground2,
      thColorHover: color.colorNeutralBackground2,
      thColorSorting: color.colorNeutralBackground2,
      tdColor: color.colorNeutralBackground1,
      tdColorHover: controlHoverColor,
      tdColorStriped: color.colorNeutralBackground2,
      thTextColor: color.colorNeutralForeground1,
      tdTextColor: color.colorNeutralForeground2,
      thFontWeight: '700',
      borderRadius: radius.medium,
      borderColor: color.colorStroke1
    },
    Dialog: {
      borderRadius: radius.large,
      border: defaultBorder,
      color: color.colorNeutralBackground1,
      titleTextColor: color.colorNeutralForeground1,
      textColor: color.colorNeutralForeground2
    },
    Dropdown: {
      borderRadius: radius.medium,
      color: color.colorNeutralBackgroundElevated,
      dividerColor: color.colorStroke1,
      optionColorHover: controlHoverColor,
      optionColorActive: controlActiveColor,
      optionTextColor: color.colorNeutralForeground2,
      optionTextColorHover: color.colorNeutralForeground1,
      optionTextColorActive: color.colorBrandForeground,
      prefixColor: color.colorBrandForeground,
      suffixColor: color.colorNeutralForeground3
    },
    Drawer: {
      borderRadius: radius.large,
      color: color.colorNeutralBackground1,
      textColor: color.colorNeutralForeground2,
      titleTextColor: color.colorNeutralForeground1,
      headerBorderBottom: defaultBorder,
      footerBorderTop: defaultBorder,
      boxShadow: shadow.heavy
    },
    InternalSelection: {
      borderRadius: radius.medium,
      color: color.colorNeutralBackgroundElevated,
      colorActive: controlHoverColor,
      border: defaultBorder,
      borderHover: strongBorder,
      borderActive: strongBorder,
      borderFocus: strongBorder,
      boxShadowHover: 'none',
      boxShadowActive: controlFocusShadow,
      boxShadowFocus: controlFocusShadow,
      textColor: color.colorNeutralForeground1,
      placeholderColor: color.colorNeutralForeground3
    },
    InternalSelectMenu: {
      borderRadius: radius.medium,
      color: color.colorNeutralBackgroundElevated,
      optionColorPending: controlHoverColor,
      optionColorActive: controlActiveColor,
      optionColorActivePending: controlActiveColor,
      optionTextColor: color.colorNeutralForeground2,
      optionTextColorActive: color.colorBrandForeground,
      actionDividerColor: color.colorStroke1
    },
    Input: {
      borderRadius: radius.medium,
      color: color.colorNeutralBackgroundElevated,
      colorFocus: color.colorNeutralBackgroundElevated,
      border: defaultBorder,
      borderHover: strongBorder,
      borderFocus: strongBorder,
      boxShadowFocus: controlFocusShadow,
      caretColor: color.colorBrandForeground,
      textColor: color.colorNeutralForeground1,
      placeholderColor: color.colorNeutralForeground3
    },
    Menu: {
      itemBorderRadius: radius.medium,
      itemTextColorActive: color.colorBrandForeground,
      itemIconColorActive: color.colorBrandForeground,
      itemColorActive: color.colorBrandSubtleBackground,
      itemColorActiveHover: color.colorBrandSubtleBackground
    },
    Message: {
      borderRadius: radius.medium,
      border: defaultBorder,
      color: color.colorNeutralBackgroundElevated,
      boxShadow: shadow.medium,
      textColor: color.colorNeutralForeground1
    },
    Modal: {
      borderRadius: radius.large
    },
    Popover: {
      borderRadius: radius.medium,
      color: color.colorNeutralBackgroundElevated,
      dividerColor: color.colorStroke1,
      textColor: color.colorNeutralForeground1,
      boxShadow: shadow.medium
    },
    Select: {
      menuBoxShadow: shadow.medium
    },
    Tag: {
      borderRadius: radius.round,
      border: defaultBorder,
      color: color.colorNeutralBackground2,
      colorBordered: color.colorNeutralBackgroundElevated,
      textColor: color.colorNeutralForeground2,
      fontWeightStrong: '700'
    },
    Table: {
      borderRadius: radius.medium,
      borderColor: color.colorStroke1,
      thColor: color.colorNeutralBackground2,
      tdColor: color.colorNeutralBackground1,
      tdColorStriped: color.colorNeutralBackground2,
      thTextColor: color.colorNeutralForeground1,
      tdTextColor: color.colorNeutralForeground2,
      thFontWeight: '700'
    }
  }
}

export const naiveThemeOverrides = buildNaiveThemeOverrides('light')
