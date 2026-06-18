/**
 * 路由 chunk 空闲预热单元测试。
 *
 * :Project: adaptive-edu
 * :File: prefetch.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-18
 */
import { withRouteChunkPrefetch } from '../prefetch'

const IDLE_TIMEOUT_MS = 1200

describe('router/prefetch', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('prefetches frequent route chunks after the home route is loaded once', async () => {
    vi.useFakeTimers()
    const routeImporter = vi.fn<() => Promise<string>>().mockResolvedValue('dashboard')
    const firstPrefetchImporter = vi.fn<() => Promise<string>>().mockResolvedValue('learning-path')
    const secondPrefetchImporter = vi.fn<() => Promise<string>>().mockResolvedValue('knowledge-map')
    const loadRoute = withRouteChunkPrefetch(routeImporter, 'student-home-test', [
      firstPrefetchImporter,
      secondPrefetchImporter,
    ])

    await expect(loadRoute()).resolves.toBe('dashboard')
    expect(firstPrefetchImporter).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(IDLE_TIMEOUT_MS)

    expect(firstPrefetchImporter).toHaveBeenCalledTimes(1)
    expect(secondPrefetchImporter).toHaveBeenCalledTimes(1)

    await loadRoute()
    await vi.advanceTimersByTimeAsync(IDLE_TIMEOUT_MS)

    expect(routeImporter).toHaveBeenCalledTimes(2)
    expect(firstPrefetchImporter).toHaveBeenCalledTimes(1)
    expect(secondPrefetchImporter).toHaveBeenCalledTimes(1)
  })

  it('does not prefetch sibling chunks when the current route chunk fails', async () => {
    vi.useFakeTimers()
    const chunkError = new Error('chunk failed')
    const routeImporter = vi.fn<() => Promise<string>>().mockRejectedValue(chunkError)
    const prefetchImporter = vi.fn<() => Promise<string>>().mockResolvedValue('users')
    const loadRoute = withRouteChunkPrefetch(routeImporter, 'admin-home-test', [
      prefetchImporter,
    ])

    await expect(loadRoute()).rejects.toThrow('chunk failed')
    await vi.advanceTimersByTimeAsync(IDLE_TIMEOUT_MS)

    expect(prefetchImporter).not.toHaveBeenCalled()
  })
})
