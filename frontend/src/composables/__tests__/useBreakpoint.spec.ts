/**
 * 响应式断点 composable 单元测试。
 *
 * :Project: adaptive-edu
 * :File: useBreakpoint.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-13
 */
import { defineComponent, nextTick } from 'vue'
import { mount } from '@vue/test-utils'

import { useBreakpoint } from '../useBreakpoint'

interface MatchMediaController {
  countListeners: () => number
  setWidth: (width: number) => void
}

function mockMatchMedia(initialWidth: number): MatchMediaController {
  let currentWidth = initialWidth
  const listeners = new Map<string, Set<(event: MediaQueryListEvent) => void>>()

  /**
   * 判断媒体查询在当前宽度下是否命中。
   *
   * :param query: 媒体查询。
   * :returns: 是否命中。
   */
  function queryMatches(query: string): boolean {
    return query.includes('767') ? currentWidth <= 767 : currentWidth <= 1023
  }

  Object.defineProperty(window, 'innerWidth', {
    configurable: true,
    writable: true,
    value: currentWidth
  })

  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      get matches() {
        return queryMatches(query)
      },
      media: query,
      onchange: null,
      addEventListener: (_event: string, callback: (event: MediaQueryListEvent) => void) => {
        const queryListeners = listeners.get(query) ?? new Set<(event: MediaQueryListEvent) => void>()
        queryListeners.add(callback)
        listeners.set(query, queryListeners)
      },
      removeEventListener: (_event: string, callback: (event: MediaQueryListEvent) => void) => {
        listeners.get(query)?.delete(callback)
      },
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn()
    }))
  })

  return {
    countListeners(): number {
      return Array.from(listeners.values()).reduce((total, queryListeners) => total + queryListeners.size, 0)
    },
    setWidth(width: number): void {
      currentWidth = width
      window.innerWidth = width
      listeners.forEach((queryListeners, query) => {
        const event = { matches: queryMatches(query) } as MediaQueryListEvent
        queryListeners.forEach(listener => listener(event))
      })
      window.dispatchEvent(new Event('resize'))
    }
  }
}

const BreakpointProbe = defineComponent({
  setup() {
    return useBreakpoint()
  },
  template: '<div>{{ state.width }}-{{ state.isMobile }}-{{ state.isTablet }}-{{ state.isDesktop }}</div>'
})

describe('composables/useBreakpoint', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('resolves desktop, tablet and mobile breakpoints', async () => {
    const mediaController = mockMatchMedia(1280)
    const wrapper = mount(BreakpointProbe)

    expect(wrapper.text()).toBe('1280-false-false-true')

    mediaController.setWidth(900)
    await nextTick()
    expect(wrapper.text()).toBe('900-false-true-false')

    mediaController.setWidth(390)
    await nextTick()
    expect(wrapper.text()).toBe('390-true-true-false')
  })

  it('removes media query listeners on unmount', () => {
    const mediaController = mockMatchMedia(390)
    const wrapper = mount(BreakpointProbe)

    expect(mediaController.countListeners()).toBe(2)
    wrapper.unmount()
    expect(mediaController.countListeners()).toBe(0)
  })
})
