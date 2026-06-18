/**
 * 离开作答页面确认能力。
 *
 * :Project: adaptive-edu
 * :File: useLeaveConfirm.ts
 * :Author: Qintsg
 * :Date: 2026-06-13
 */
import { onBeforeUnmount, onMounted, type Ref } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'

import { appDialog } from '@/utils/feedback'

export interface UseLeaveConfirmOptions {
  shouldBlock: Ref<boolean> | (() => boolean)
  message?: string
  title?: string
  confirmText?: string
  cancelText?: string
}

export interface UseLeaveConfirmReturn {
  handleBeforeUnload: (event: BeforeUnloadEvent) => string | undefined
}

/**
 * 读取是否需要阻止离开。
 *
 * :param source: ref 或回调。
 * :returns: 是否阻止。
 */
function resolveShouldBlock(source: Ref<boolean> | (() => boolean)): boolean {
  return typeof source === 'function' ? source() : source.value
}

/**
 * 注册路由离开与浏览器刷新关闭双拦截。
 *
 * :param options: 确认文案和阻止条件。
 * :returns: beforeunload 处理函数，便于测试。
 */
export function useLeaveConfirm(options: UseLeaveConfirmOptions): UseLeaveConfirmReturn {
  const message = options.message ?? '当前作答进度已保存为草稿，离开后可以回来继续。确定离开吗？'

  /**
   * 浏览器刷新/关闭时触发原生离开确认。
   *
   * :param event: beforeunload 事件。
   * :returns: 原生确认需要的返回值。
   */
  function handleBeforeUnload(event: BeforeUnloadEvent): string | undefined {
    if (!resolveShouldBlock(options.shouldBlock)) return undefined
    event.preventDefault()
    event.returnValue = ''
    return ''
  }

  onBeforeRouteLeave(async () => {
    if (!resolveShouldBlock(options.shouldBlock)) return true
    try {
      await appDialog.confirm(message, options.title ?? '离开作答页面', {
        confirmButtonText: options.confirmText ?? '离开页面',
        cancelButtonText: options.cancelText ?? '继续作答',
        type: 'warning'
      })
      return true
    } catch {
      return false
    }
  })

  onMounted(() => {
    if (typeof window !== 'undefined') {
      window.addEventListener('beforeunload', handleBeforeUnload)
    }
  })

  onBeforeUnmount(() => {
    if (typeof window !== 'undefined') {
      window.removeEventListener('beforeunload', handleBeforeUnload)
    }
  })

  return {
    handleBeforeUnload
  }
}
