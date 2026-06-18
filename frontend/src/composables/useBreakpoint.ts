/**
 * 响应式断点状态。
 *
 * :Project: adaptive-edu
 * :File: useBreakpoint.ts
 * :Author: Qintsg
 * :Date: 2026-06-13
 */
import { computed, onBeforeUnmount, onMounted, ref, type ComputedRef, type Ref } from 'vue'

export interface BreakpointState {
  width: number
  isMobile: boolean
  isTablet: boolean
  isDesktop: boolean
}

export interface UseBreakpointReturn {
  width: Readonly<Ref<number>>
  isMobile: Readonly<Ref<boolean>>
  isTablet: Readonly<Ref<boolean>>
  isDesktop: Readonly<ComputedRef<boolean>>
  state: Readonly<ComputedRef<BreakpointState>>
}

const MOBILE_QUERY = '(max-width: 767px)'
const TABLET_QUERY = '(max-width: 1023px)'

/**
 * 获取当前视口宽度。
 *
 * :returns: 当前窗口宽度；非浏览器环境返回 1024。
 */
function getViewportWidth(): number {
  return typeof window === 'undefined' ? 1024 : window.innerWidth
}

/**
 * 安全创建 MediaQueryList。
 *
 * :param query: 媒体查询字符串。
 * :returns: MediaQueryList；不支持时返回 null。
 */
function createMediaQuery(query: string): MediaQueryList | null {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return null
  }
  return window.matchMedia(query)
}

/**
 * 封装布局断点，供壳层与页面复用。
 *
 * :returns: 当前断点状态。
 */
export function useBreakpoint(): UseBreakpointReturn {
  const width = ref(getViewportWidth())
  const isMobile = ref(false)
  const isTablet = ref(false)
  const mobileQuery = createMediaQuery(MOBILE_QUERY)
  const tabletQuery = createMediaQuery(TABLET_QUERY)

  /**
   * 同步媒体查询结果。
   *
   * :returns: 无返回值。
   */
  function syncBreakpointState(): void {
    width.value = getViewportWidth()
    isMobile.value = mobileQuery?.matches ?? width.value <= 767
    isTablet.value = tabletQuery?.matches ?? width.value <= 1023
  }

  const isDesktop = computed(() => !isTablet.value)
  const state = computed<BreakpointState>(() => ({
    width: width.value,
    isMobile: isMobile.value,
    isTablet: isTablet.value,
    isDesktop: isDesktop.value
  }))

  onMounted(() => {
    syncBreakpointState()
    mobileQuery?.addEventListener('change', syncBreakpointState)
    tabletQuery?.addEventListener('change', syncBreakpointState)
    window.addEventListener('resize', syncBreakpointState)
  })

  onBeforeUnmount(() => {
    mobileQuery?.removeEventListener('change', syncBreakpointState)
    tabletQuery?.removeEventListener('change', syncBreakpointState)
    if (typeof window !== 'undefined') {
      window.removeEventListener('resize', syncBreakpointState)
    }
  })

  syncBreakpointState()

  return {
    width,
    isMobile,
    isTablet,
    isDesktop,
    state
  }
}
