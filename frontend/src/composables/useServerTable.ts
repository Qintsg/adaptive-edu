/**
 * 服务端分页表格状态机。
 *
 * :Project: adaptive-edu
 * :File: useServerTable.ts
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import { computed, reactive, ref, type ComputedRef, type Ref } from 'vue'
import type { PaginationProps } from 'naive-ui'

export interface ServerTableQuery {
  page: number
  pageSize: number
}

export interface ServerTableResult<Row> {
  rows: Row[]
  total: number
}

export type ServerTableLoader<Row, Filter extends Record<string, unknown>> = (
  query: ServerTableQuery,
  filters: Filter
) => Promise<ServerTableResult<Row>>

export interface UseServerTableOptions<Row, Filter extends Record<string, unknown>> {
  initialPage?: number
  initialPageSize?: number
  pageSizes?: number[]
  filters: Filter
  load: ServerTableLoader<Row, Filter>
  onPaginationChange?: () => void
}

export interface UseServerTableReturn<Row, Filter extends Record<string, unknown>> {
  rows: Ref<Row[]>
  loading: Ref<boolean>
  error: Ref<unknown>
  filters: Filter
  pagination: ComputedRef<PaginationProps>
  refresh: () => Promise<void>
  resetAndRefresh: () => Promise<void>
  buildQuery: () => ServerTableQuery
}

/**
 * 创建可直挂 Naive DataTable 的服务端分页状态。
 *
 * :param options: 表格初始分页、筛选对象和加载函数。
 * :returns: 表格数据、加载态、筛选对象、分页对象和刷新方法。
 */
export function useServerTable<Row, Filter extends Record<string, unknown>>(
  options: UseServerTableOptions<Row, Filter>
): UseServerTableReturn<Row, Filter> {
  const rows = ref<Row[]>([]) as Ref<Row[]>
  const loading = ref(false)
  const error = ref<unknown>(null)
  const page = ref(options.initialPage ?? 1)
  const pageSize = ref(options.initialPageSize ?? 10)
  const itemCount = ref(0)
  const filters = reactive(options.filters) as Filter
  let activeRequestId = 0

  /**
   * 构建当前页请求参数。
   *
   * :returns: 当前 page/pageSize 查询。
   */
  function buildQuery(): ServerTableQuery {
    return {
      page: page.value,
      pageSize: pageSize.value
    }
  }

  /**
   * 加载当前筛选和分页下的数据。
   *
   * :returns: 无返回值。
   */
  async function refresh(): Promise<void> {
    const requestId = activeRequestId + 1
    activeRequestId = requestId
    loading.value = true
    error.value = null

    try {
      const result = await options.load(buildQuery(), filters)
      if (requestId !== activeRequestId) {
        return
      }

      rows.value = result.rows
      itemCount.value = result.total
    } catch (caughtError) {
      if (requestId === activeRequestId) {
        rows.value = []
        itemCount.value = 0
        error.value = caughtError
      }
    } finally {
      if (requestId === activeRequestId) {
        loading.value = false
      }
    }
  }

  /**
   * 将页码重置到第一页后刷新。
   *
   * :returns: 无返回值。
   */
  async function resetAndRefresh(): Promise<void> {
    page.value = 1
    await refresh()
  }

  const pagination = computed<PaginationProps>(() => ({
    page: page.value,
    pageSize: pageSize.value,
    itemCount: itemCount.value,
    pageSizes: options.pageSizes ?? [10, 20, 50],
    showSizePicker: true,
    prefix: ({ itemCount: total }) => `共 ${total} 条`,
    onUpdatePage: (nextPage: number) => {
      options.onPaginationChange?.()
      page.value = nextPage
      void refresh()
    },
    onUpdatePageSize: (nextPageSize: number) => {
      options.onPaginationChange?.()
      pageSize.value = nextPageSize
      page.value = 1
      void refresh()
    }
  }))

  return {
    rows,
    loading,
    error,
    filters,
    pagination,
    refresh,
    resetAndRefresh,
    buildQuery
  }
}
