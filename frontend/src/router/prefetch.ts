/**
 * 路由懒加载 chunk 的空闲预热工具。
 *
 * :Project: adaptive-edu
 * :File: prefetch.ts
 * :Author: Qintsg
 * :Date: 2026-06-18
 */

export type RouteChunkImporter = () => Promise<unknown>

const DEFAULT_IDLE_TIMEOUT_MS = 1200
const prefetchedGroups = new Set<string>()

/**
 * 在浏览器空闲时执行回调，不支持 requestIdleCallback 时使用短延迟兜底。
 *
 * :param callback: 待执行任务。
 * :param timeoutMs: 空闲等待上限。
 * :returns: 无返回值。
 */
function scheduleIdleTask(callback: () => void, timeoutMs: number): void {
  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(callback, { timeout: timeoutMs })
    return
  }
  window.setTimeout(callback, Math.min(timeoutMs, DEFAULT_IDLE_TIMEOUT_MS))
}

/**
 * 预热一组路由 chunk，同组只执行一次。
 *
 * :param groupKey: 预热分组。
 * :param importers: 动态导入函数。
 * :param timeoutMs: 空闲等待上限。
 * :returns: 无返回值。
 */
export function prefetchRouteChunks(
  groupKey: string,
  importers: readonly RouteChunkImporter[],
  timeoutMs = DEFAULT_IDLE_TIMEOUT_MS,
): void {
  if (!groupKey || prefetchedGroups.has(groupKey) || importers.length === 0) {
    return
  }
  prefetchedGroups.add(groupKey)

  scheduleIdleTask(() => {
    void Promise.allSettled(importers.map(importer => importer()))
  }, timeoutMs)
}

/**
 * 包装路由组件导入器，在目标路由首次打开后安排同角色高频页面预热。
 *
 * :param importer: 当前路由组件导入器。
 * :param groupKey: 预热分组。
 * :param prefetchImporters: 待预热组件导入器。
 * :returns: 带预热副作用的动态导入器。
 */
export function withRouteChunkPrefetch<T>(
  importer: () => Promise<T>,
  groupKey: string,
  prefetchImporters: readonly RouteChunkImporter[],
): () => Promise<T> {
  return () => {
    const componentPromise = importer()
    void componentPromise.then(
      () => prefetchRouteChunks(groupKey, prefetchImporters),
      () => undefined,
    )
    return componentPromise
  }
}
