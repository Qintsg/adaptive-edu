<template>
  <div class="log-view">
    <n-card class="page-header" shadow="never">
      <div class="page-header__content">
        <div>
          <h2>系统日志</h2>
          <p>按状态、模块、用户和时间范围追踪系统操作与失败上下文。</p>
        </div>
        <div class="page-header__actions">
          <n-switch v-model:value="autoRefreshEnabled" @update:value="handleAutoRefreshToggle">
            <template #checked>自动刷新</template>
            <template #unchecked>手动刷新</template>
          </n-switch>
          <n-button secondary :loading="table.loading.value" @click="manualRefresh">
            <template #icon>
              <AppIcon name="ArrowSync" />
            </template>
            刷新
          </n-button>
        </div>
      </div>
    </n-card>

    <SectionCard
      title="日志列表"
      description="筛选系统操作记录，快速定位失败请求、操作用户和模块上下文。"
      :status="logSectionStatus"
      empty-title="暂无系统日志"
      empty-description="当前筛选条件下没有日志记录，可调整时间范围或清空筛选后查看。"
      error-title="日志加载失败"
      error-description="系统日志暂时无法获取，请检查网络或后端服务状态后重试。"
      @retry="table.refresh"
    >
      <template #emptyAction>
        <n-button secondary @click="resetFilter">清空筛选</n-button>
      </template>

      <ToolbarRow>
        <template #start>
          <n-select
            v-model:value="table.filters.level"
            placeholder="日志状态"
            clearable
            :options="levelOptions"
            class="level-filter"
            @update:value="handleFilterChange"
          />
          <n-select
            v-model:value="table.filters.module"
            placeholder="模块"
            clearable
            :options="moduleOptions"
            class="module-filter"
            @update:value="handleFilterChange"
          />
          <n-select
            v-model:value="table.filters.actionType"
            placeholder="操作"
            clearable
            :options="actionTypeOptions"
            class="action-filter"
            @update:value="handleFilterChange"
          />
          <n-input
            v-model:value="table.filters.userId"
            placeholder="用户 ID"
            clearable
            class="user-filter"
            @keyup.enter="handleFilterChange"
          />
          <n-segmented
            v-model:value="table.filters.quickRange"
            :options="quickRangeOptions"
            class="quick-range"
            @update:value="handleQuickRangeChange"
          />
          <n-date-picker
            v-if="table.filters.quickRange === 'custom'"
            v-model:value="table.filters.dateRange"
            type="daterange"
            clearable
            class="date-filter"
            @update:value="handleFilterChange"
          />
          <n-input
            v-model:value="table.filters.keyword"
            placeholder="搜索描述/用户/路径/错误"
            clearable
            class="keyword-filter"
            @keyup.enter="handleFilterChange"
          />
          <n-button type="primary" @click="handleFilterChange">搜索</n-button>
          <n-button @click="resetFilter">重置</n-button>
        </template>
        <template #end>
          <n-button secondary @click="exportCurrentLogs">
            <template #icon>
              <AppIcon name="Download" />
            </template>
            导出当前筛选
          </n-button>
        </template>
      </ToolbarRow>

      <n-data-table
        remote
        :columns="columns"
        :data="table.rows.value"
        :loading="table.loading.value"
        :pagination="table.pagination.value"
        :row-key="rowKey"
        :row-props="rowProps"
        :scroll-x="1260"
      />
    </SectionCard>

    <LogDetailDrawer
      v-model:show="detailDrawerVisible"
      :log="selectedLog"
      @copy="copyLogContext"
    />
  </div>
</template>

<script setup lang="ts">
/**
 * 管理端系统日志视图。
 *
 * :Project: adaptive-edu
 * :File: LogView.vue
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { type SelectOption } from 'naive-ui'

import AppIcon from '@/components/common/AppIcon.vue'
import SectionCard, { type SectionCardStatus } from '@/components/common/SectionCard.vue'
import ToolbarRow from '@/components/common/ToolbarRow.vue'
import { useServerTable } from '@/composables/useServerTable'
import { downloadFile } from '@/utils/csv'
import { appMessage } from '@/utils/feedback'
import {
  exportLogs,
  getLogOptions,
  getLogs,
  type AdminLogPayload
} from '@/api/admin/log'
import LogDetailDrawer from './logs/LogDetailDrawer.vue'
import { createLogTableColumns } from './logs/logTableColumns'
import {
  buildLogParams,
  normalizeOperationLog,
  type LogFilter,
  type LogQuickRange,
  type OperationLogRow
} from './logs/logViewModels'

const AUTO_REFRESH_INTERVAL_MS = 30000

const levelOptions: SelectOption[] = [
  { label: '成功 (INFO)', value: 'info' },
  { label: '失败 (ERROR)', value: 'error' }
]

const quickRangeOptions: SelectOption[] = [
  { label: '全部', value: 'all' },
  { label: '今天', value: 'today' },
  { label: '近 7 天', value: '7d' },
  { label: '自定义', value: 'custom' }
]

const moduleOptions = ref<SelectOption[]>([])
const actionTypeOptions = ref<SelectOption[]>([])
const autoRefreshEnabled = ref(false)
const detailDrawerVisible = ref(false)
const selectedLog = ref<AdminLogPayload | null>(null)
let autoRefreshTimer: number | null = null

const table = useServerTable<OperationLogRow, LogFilter>({
  initialPageSize: 20,
  pageSizes: [10, 20, 50, 100],
  filters: {
    level: null,
    module: null,
    actionType: null,
    userId: '',
    quickRange: 'all',
    dateRange: null,
    keyword: ''
  },
  async load(query, filters) {
    const response = await getLogs(buildLogParams(query, filters))
    const rows = Array.isArray(response.results)
      ? response.results.map((rawLog, index) => normalizeOperationLog(rawLog, index))
      : []
    return { rows, total: response.count ?? rows.length }
  }
})

const logSectionStatus = computed<SectionCardStatus>(() => {
  if (table.loading.value && table.rows.value.length === 0) return 'loading'
  if (table.error.value) return 'error'
  return table.rows.value.length ? 'ready' : 'empty'
})

const columns = createLogTableColumns({
  openLogDetail,
  copyLogContext: content => {
    void copyLogContext(content)
  }
})

/**
 * 表格行 key。
 *
 * :param row: 日志行。
 * :returns: 唯一标识。
 */
function rowKey(row: OperationLogRow): number | string {
  return row.logId
}

/**
 * 构建行交互属性。
 *
 * :param row: 日志行。
 * :returns: 行 DOM 属性。
 */
function rowProps(row: OperationLogRow): Record<string, unknown> {
  return {
    class: row.isSuccess ? 'log-table-row' : 'log-table-row log-table-row--error',
    onClick: () => openLogDetail(row)
  }
}

/**
 * 筛选变更后回到第一页并刷新。
 *
 * :returns: 无返回值。
 */
function handleFilterChange(): void {
  void table.resetAndRefresh()
}

/**
 * 快捷时间范围变化处理。
 *
 * :param range: 时间范围模式。
 * :returns: 无返回值。
 */
function handleQuickRangeChange(range: LogQuickRange): void {
  table.filters.quickRange = range
  if (range !== 'custom') {
    table.filters.dateRange = null
    handleFilterChange()
  }
}

/**
 * 重置筛选条件。
 *
 * :returns: 无返回值。
 */
function resetFilter(): void {
  table.filters.level = null
  table.filters.module = null
  table.filters.actionType = null
  table.filters.userId = ''
  table.filters.quickRange = 'all'
  table.filters.dateRange = null
  table.filters.keyword = ''
  handleFilterChange()
}

/**
 * 手动刷新当前日志页。
 *
 * :returns: 无返回值。
 */
function manualRefresh(): void {
  void table.refresh()
}

/**
 * 导出当前筛选条件下的日志。
 *
 * :returns: 无返回值。
 */
async function exportCurrentLogs(): Promise<void> {
  try {
    const blob = await exportLogs(buildLogParams(table.buildQuery(), table.filters))
    downloadFile(blob, 'operation-logs.csv')
  } catch (error) {
    console.error('导出日志失败:', error)
    appMessage.error('导出日志失败')
  }
}

/**
 * 打开日志详情抽屉。
 *
 * :param row: 日志行。
 * :returns: 无返回值。
 */
function openLogDetail(row: OperationLogRow): void {
  selectedLog.value = row.payload
  detailDrawerVisible.value = true
}

/**
 * 复制日志上下文。
 *
 * :param content: 要复制的 JSON 文本。
 * :returns: 无返回值。
 */
async function copyLogContext(content: string): Promise<void> {
  try {
    if (!navigator.clipboard?.writeText) {
      appMessage.warning('当前浏览器不支持自动复制')
      return
    }
    await navigator.clipboard.writeText(content)
    appMessage.success('日志上下文已复制')
  } catch (error) {
    console.error('复制日志上下文失败:', error)
    appMessage.error('复制失败，请手动选择上下文复制')
  }
}

/**
 * 自动刷新开关变更。
 *
 * :param enabled: 是否启用自动刷新。
 * :returns: 无返回值。
 */
function handleAutoRefreshToggle(enabled: boolean): void {
  autoRefreshEnabled.value = enabled
  if (enabled) {
    startAutoRefresh()
    return
  }
  stopAutoRefresh()
}

/**
 * 启动 30 秒自动刷新。
 *
 * :returns: 无返回值。
 */
function startAutoRefresh(): void {
  stopAutoRefresh()
  autoRefreshTimer = window.setInterval(() => {
    void table.refresh()
  }, AUTO_REFRESH_INTERVAL_MS)
}

/**
 * 停止自动刷新。
 *
 * :returns: 无返回值。
 */
function stopAutoRefresh(): void {
  if (autoRefreshTimer !== null) {
    window.clearInterval(autoRefreshTimer)
    autoRefreshTimer = null
  }
}

/**
 * 加载日志筛选选项。
 *
 * :returns: 无返回值。
 */
async function loadLogOptions(): Promise<void> {
  try {
    const options = await getLogOptions()
    moduleOptions.value = (options.modules ?? []).map(option => ({
      label: option.label,
      value: option.value
    }))
    actionTypeOptions.value = (options.action_types ?? []).map(option => ({
      label: option.label,
      value: option.value
    }))
  } catch (error) {
    console.error('加载日志筛选选项失败:', error)
  }
}

onMounted(() => {
  void loadLogOptions()
  void table.refresh()
})

onBeforeUnmount(() => {
  stopAutoRefresh()
})
</script>

<style scoped>
.page-header {
  margin-bottom: 20px;
}

.page-header__content {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  align-items: center;
  flex-wrap: wrap;
}

.page-header h2 {
  margin: 0;
  font-size: 20px;
}

.page-header p {
  margin: 6px 0 0;
  color: var(--text-secondary);
  font-size: 13px;
}

.page-header__actions {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.level-filter,
.module-filter,
.action-filter {
  width: 140px;
}

.user-filter {
  width: 120px;
}

.quick-range {
  min-width: 260px;
}

.date-filter {
  width: 260px;
}

.keyword-filter {
  width: min(280px, 100%);
}

.description-with-error {
  display: inline-flex;
  gap: 4px;
  min-width: 0;
}

:deep(.log-table-row) {
  cursor: pointer;
}

:deep(.log-table-row--error td) {
  background: rgba(196, 49, 75, 0.05);
}

@media (max-width: 768px) {
  .level-filter,
  .module-filter,
  .action-filter,
  .user-filter,
  .quick-range,
  .date-filter,
  .keyword-filter {
    width: 100%;
  }
}
</style>
