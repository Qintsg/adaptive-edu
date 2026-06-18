/**
 * 主题状态存储。
 *
 * :Project: adaptive-edu
 * :File: theme.ts
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import { computed, onScopeDispose, ref, watch } from 'vue'
import { darkTheme, type GlobalTheme } from 'naive-ui'
import { defineStore } from 'pinia'

import { applyFluentCssVars } from '@/theme/css-vars'
import type { FluentThemeMode } from '@/theme/fluent-tokens'
import { buildNaiveThemeOverrides } from '@/theme/naive'

export type ThemePreference = FluentThemeMode | 'system'

const THEME_STORAGE_KEY = 'adaptive-edu-theme'
const LEGACY_THEME_STORAGE_KEY = 'theme_mode'

function normalizeThemePreference(value: unknown): ThemePreference {
  return value === 'dark' || value === 'light' || value === 'system' ? value : 'system'
}

function readStoredThemePreference(): ThemePreference {
  if (typeof window === 'undefined') {
    return 'system'
  }
  return normalizeThemePreference(
    localStorage.getItem(THEME_STORAGE_KEY) || localStorage.getItem(LEGACY_THEME_STORAGE_KEY)
  )
}

function getSystemThemeMode(): FluentThemeMode {
  if (typeof window === 'undefined') {
    return 'light'
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function persistThemePreference(preference: ThemePreference): void {
  localStorage.setItem(THEME_STORAGE_KEY, preference)
  localStorage.setItem(LEGACY_THEME_STORAGE_KEY, preference)
}

function applyDocumentTheme(mode: FluentThemeMode, preference: ThemePreference): void {
  const root = document.documentElement
  root.classList.toggle('dark', mode === 'dark')
  root.dataset.theme = mode
  root.dataset.themePreference = preference
  applyFluentCssVars(root, mode)
}

export const useThemeStore = defineStore('theme', () => {
  const preference = ref<ThemePreference>(readStoredThemePreference())
  const systemMode = ref<FluentThemeMode>(getSystemThemeMode())
  const resolvedMode = computed<FluentThemeMode>(() => (
    preference.value === 'system' ? systemMode.value : preference.value
  ))
  const naiveTheme = computed<GlobalTheme | null>(() => (
    resolvedMode.value === 'dark' ? darkTheme : null
  ))
  const naiveThemeOverrides = computed(() => buildNaiveThemeOverrides(resolvedMode.value))

  let mediaQuery: MediaQueryList | null = null
  const updateSystemMode = (): void => {
    systemMode.value = getSystemThemeMode()
  }

  function setPreference(nextPreference: ThemePreference): void {
    preference.value = normalizeThemePreference(nextPreference)
  }

  function toggleTheme(): void {
    setPreference(resolvedMode.value === 'dark' ? 'light' : 'dark')
  }

  function initTheme(): void {
    if (typeof window === 'undefined') {
      return
    }
    mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
    updateSystemMode()
    mediaQuery.addEventListener('change', updateSystemMode)
    applyDocumentTheme(resolvedMode.value, preference.value)
  }

  watch([preference, resolvedMode], () => {
    persistThemePreference(preference.value)
    applyDocumentTheme(resolvedMode.value, preference.value)
  })

  onScopeDispose(() => {
    mediaQuery?.removeEventListener('change', updateSystemMode)
  })

  return {
    preference,
    resolvedMode,
    naiveTheme,
    naiveThemeOverrides,
    initTheme,
    setPreference,
    toggleTheme
  }
})
