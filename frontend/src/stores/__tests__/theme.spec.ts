/**
 * 主题 store 单元测试。
 *
 * :Project: adaptive-edu
 * :File: theme.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'

import { useThemeStore } from '../theme'

function mockMatchMedia(matches: boolean): void {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn()
    }))
  })
}

describe('stores/theme', () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.className = ''
    document.documentElement.removeAttribute('data-theme')
    document.documentElement.removeAttribute('data-theme-preference')
    setActivePinia(createPinia())
    mockMatchMedia(false)
  })

  it('defaults to system preference and resolves light mode', () => {
    const store = useThemeStore()
    store.initTheme()
    expect(store.preference).toBe('system')
    expect(store.resolvedMode).toBe('light')
    expect(document.documentElement.dataset.theme).toBe('light')
  })

  it('reads legacy theme storage key', () => {
    localStorage.setItem('theme_mode', 'dark')
    const store = useThemeStore()
    store.initTheme()
    expect(store.preference).toBe('dark')
    expect(store.resolvedMode).toBe('dark')
    expect(document.documentElement.classList.contains('dark')).toBe(true)
  })

  it('persists explicit preference to both storage keys', async () => {
    const store = useThemeStore()
    store.initTheme()
    store.setPreference('dark')
    await nextTick()
    expect(localStorage.getItem('adaptive-edu-theme')).toBe('dark')
    expect(localStorage.getItem('theme_mode')).toBe('dark')
  })

  it('toggles between explicit light and dark themes', async () => {
    const store = useThemeStore()
    store.initTheme()
    store.toggleTheme()
    await nextTick()
    expect(store.preference).toBe('dark')
    expect(store.naiveTheme).not.toBeNull()
    store.toggleTheme()
    await nextTick()
    expect(store.preference).toBe('light')
    expect(store.naiveTheme).toBeNull()
  })
})
