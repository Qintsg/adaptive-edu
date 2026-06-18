/**
 * 主题偏好控件单元测试。
 *
 * :Project: adaptive-edu
 * :File: ThemePreferenceControl.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { nextTick } from 'vue'

import ThemePreferenceControl from '../ThemePreferenceControl.vue'
import { useThemeStore } from '@/stores/theme'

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

describe('ThemePreferenceControl', () => {
  beforeEach(() => {
    localStorage.clear()
    document.documentElement.className = ''
    setActivePinia(createPinia())
    mockMatchMedia(false)
  })

  it('updates the theme preference when an option is clicked', async () => {
    const store = useThemeStore()
    store.initTheme()

    const wrapper = mount(ThemePreferenceControl, {
      global: {
        stubs: {
          AppIcon: true
        }
      }
    })

    await wrapper.get('button[title="切换到暗色主题"]').trigger('click')
    await nextTick()

    expect(store.preference).toBe('dark')
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(localStorage.getItem('adaptive-edu-theme')).toBe('dark')
  })
})
