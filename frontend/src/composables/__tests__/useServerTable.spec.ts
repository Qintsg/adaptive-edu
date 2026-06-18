/**
 * 服务端分页表格状态机单元测试。
 *
 * :Project: adaptive-edu
 * :File: useServerTable.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import { nextTick } from 'vue'

import { useServerTable } from '../useServerTable'

interface TestRow {
  id: number
  name: string
}

interface TestFilters extends Record<string, unknown> {
  keyword: string
}

describe('composables/useServerTable', () => {
  it('loads rows with current pagination and filters', async () => {
    const load = vi.fn().mockResolvedValue({
      rows: [{ id: 1, name: 'A' }],
      total: 12
    })
    const table = useServerTable<TestRow, TestFilters>({
      filters: { keyword: '激活码' },
      load
    })

    await table.refresh()

    expect(load).toHaveBeenCalledWith({ page: 1, pageSize: 10 }, expect.objectContaining({ keyword: '激活码' }))
    expect(table.rows.value).toEqual([{ id: 1, name: 'A' }])
    expect(table.pagination.value.itemCount).toBe(12)
  })

  it('resets to first page when page size changes', async () => {
    const load = vi.fn().mockResolvedValue({ rows: [], total: 0 })
    const onPaginationChange = vi.fn()
    const table = useServerTable<TestRow, TestFilters>({
      initialPage: 3,
      filters: { keyword: '' },
      load,
      onPaginationChange
    })

    const updatePageSize = table.pagination.value.onUpdatePageSize
    if (Array.isArray(updatePageSize)) {
      updatePageSize.forEach(callback => callback(20))
    } else {
      updatePageSize?.(20)
    }
    await nextTick()

    expect(load).toHaveBeenCalledWith({ page: 1, pageSize: 20 }, expect.any(Object))
    expect(table.buildQuery()).toEqual({ page: 1, pageSize: 20 })
    expect(onPaginationChange).toHaveBeenCalledTimes(1)
  })

  it('notifies consumers before page changes so row selection can be cleared', async () => {
    const load = vi.fn().mockResolvedValue({ rows: [], total: 0 })
    const onPaginationChange = vi.fn()
    const table = useServerTable<TestRow, TestFilters>({
      filters: { keyword: '' },
      load,
      onPaginationChange
    })

    const updatePage = table.pagination.value.onUpdatePage
    if (Array.isArray(updatePage)) {
      updatePage.forEach(callback => callback(2))
    } else {
      updatePage?.(2)
    }
    await nextTick()

    expect(onPaginationChange).toHaveBeenCalledTimes(1)
    expect(load).toHaveBeenCalledWith({ page: 2, pageSize: 10 }, expect.any(Object))
    expect(table.buildQuery()).toEqual({ page: 2, pageSize: 10 })
  })

  it('keeps only the latest overlapping refresh result', async () => {
    let resolveFirst: (result: { rows: TestRow[]; total: number }) => void = () => {}
    const first = new Promise<{ rows: TestRow[]; total: number }>((resolve) => {
      resolveFirst = resolve
    })
    const load = vi.fn()
      .mockReturnValueOnce(first)
      .mockResolvedValueOnce({ rows: [{ id: 2, name: 'B' }], total: 1 })
    const table = useServerTable<TestRow, TestFilters>({
      filters: { keyword: '' },
      load
    })

    const firstRefresh = table.refresh()
    await table.refresh()
    resolveFirst({ rows: [{ id: 1, name: 'A' }], total: 1 })
    await firstRefresh

    expect(table.rows.value).toEqual([{ id: 2, name: 'B' }])
    expect(table.loading.value).toBe(false)
  })

  it('exposes the latest loading error and clears stale rows', async () => {
    const error = new Error('network down')
    const table = useServerTable<TestRow, TestFilters>({
      filters: { keyword: '' },
      load: vi.fn().mockRejectedValue(error)
    })

    await table.refresh()

    expect(table.rows.value).toEqual([])
    expect(table.pagination.value.itemCount).toBe(0)
    expect(table.error.value).toBe(error)
    expect(table.loading.value).toBe(false)
  })
})
