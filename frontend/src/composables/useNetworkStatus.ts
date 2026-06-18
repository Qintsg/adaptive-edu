/**
 * 浏览器在线状态监听。
 *
 * :Project: adaptive-edu
 * :File: useNetworkStatus.ts
 * :Author: Qintsg
 * :Date: 2026-06-13
 */
import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue'

export interface UseNetworkStatusReturn {
  isOnline: Readonly<Ref<boolean>>
}

/**
 * 获取当前在线状态。
 *
 * :returns: 是否在线。
 */
function getInitialOnlineStatus(): boolean {
  if (typeof navigator === 'undefined') {
    return true
  }
  return navigator.onLine
}

/**
 * 监听浏览器 online/offline 事件。
 *
 * :returns: 在线状态。
 */
export function useNetworkStatus(): UseNetworkStatusReturn {
  const isOnline = ref(getInitialOnlineStatus())

  /**
   * 同步当前在线状态。
   *
   * :returns: 无返回值。
   */
  function syncOnlineStatus(): void {
    isOnline.value = getInitialOnlineStatus()
  }

  onMounted(() => {
    window.addEventListener('online', syncOnlineStatus)
    window.addEventListener('offline', syncOnlineStatus)
    syncOnlineStatus()
  })

  onBeforeUnmount(() => {
    window.removeEventListener('online', syncOnlineStatus)
    window.removeEventListener('offline', syncOnlineStatus)
  })

  return { isOnline }
}
