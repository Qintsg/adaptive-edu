<template>
  <div class="activation-code-view">
    <n-card class="page-header" shadow="never">
      <div class="header-content">
        <div>
          <h2>激活码管理</h2>
          <p>批量生成并治理教师、管理员注册激活码。</p>
        </div>
        <n-button type="primary" @click="openGenerateModal">
          <template #icon>
            <AppIcon name="Plus" />
          </template>
          批量生成
        </n-button>
      </div>
    </n-card>

    <n-card shadow="hover">
      <ToolbarRow>
        <template #start>
          <n-select
            v-model:value="table.filters.role"
            placeholder="适用角色"
            clearable
            :options="roleOptions"
            class="filter-select"
            @update:value="handleFilterChange"
          />
          <n-select
            v-model:value="table.filters.status"
            placeholder="使用状态"
            clearable
            :options="statusOptions"
            class="filter-select"
            @update:value="handleFilterChange"
          />
          <n-button @click="resetFilter">重置</n-button>
        </template>
        <template #end>
          <n-button secondary @click="exportCurrentCodes">
            <template #icon>
              <AppIcon name="Download" />
            </template>
            导出当前筛选
          </n-button>
        </template>
      </ToolbarRow>

      <AdminTableBatchBar :selected-count="checkedRowKeys.length" @clear="clearSelection">
        <n-button size="small" type="error" secondary @click="batchDeleteSelectedCodes">
          批量删除未使用
        </n-button>
      </AdminTableBatchBar>

      <n-data-table
        remote
        :columns="columns"
        :data="table.rows.value"
        :loading="table.loading.value"
        :pagination="table.pagination.value"
        :row-key="rowKey"
        :checked-row-keys="checkedRowKeys"
        @update:checked-row-keys="handleCheckedRowKeys"
        :scroll-x="920"
        size="medium"
      />
    </n-card>

    <n-modal
      v-model:show="showGenerateModal"
      preset="card"
      title="批量生成激活码"
      class="generate-modal"
      :style="{ width: '420px', maxWidth: 'calc(100vw - 32px)' }"
      @after-leave="resetGenerateForm"
    >
      <n-form
        ref="generateFormRef"
        :model="generateForm"
        :rules="generateRules"
        label-placement="top"
      >
        <n-form-item label="适用角色" path="role">
          <n-select v-model:value="generateForm.role" :options="roleOptions" />
        </n-form-item>
        <n-form-item label="生成数量" path="count">
          <n-input-number v-model:value="generateForm.count" :min="1" :max="50" class="full-width" />
        </n-form-item>
        <n-form-item label="过期时间">
          <n-date-picker
            v-model:value="generateForm.expiresAt"
            type="date"
            clearable
            class="full-width"
            placeholder="选择过期日期"
          />
        </n-form-item>
        <n-form-item label="备注">
          <n-input v-model:value="generateForm.remark" placeholder="可选备注" />
        </n-form-item>
      </n-form>
      <template #footer>
        <div class="modal-footer">
          <n-button @click="showGenerateModal = false">取消</n-button>
          <n-button type="primary" :loading="generateLoading" @click="generateCodes">
            生成
          </n-button>
        </div>
      </template>
    </n-modal>
    <GeneratedActivationCodesModal
      :show="showGeneratedCodesModal"
      :codes="generatedCodes"
      @update:show="handleGeneratedCodesVisible"
    />
  </div>
</template>

<script setup lang="ts">
/**
 * 管理端激活码管理视图。
 *
 * :Project: adaptive-edu
 * :File: ActivationCodeView.vue
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import { h, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  NButton,
  NCode,
  NDropdown,
  NIcon,
  NSpace,
  NTag,
  type DataTableColumns,
  type DataTableRowKey,
  type DropdownOption,
  type FormInst,
  type FormRules,
  type SelectOption
} from 'naive-ui'

import AdminTableBatchBar from '@/components/common/AdminTableBatchBar.vue'
import AppIcon from '@/components/common/AppIcon.vue'
import ToolbarRow from '@/components/common/ToolbarRow.vue'
import { useServerTable } from '@/composables/useServerTable'
import { downloadFile } from '@/utils/csv'
import { appDialog, appMessage } from '@/utils/feedback'
import GeneratedActivationCodesModal from './activation/GeneratedActivationCodesModal.vue'
import {
  Copy24Regular
} from '@vicons/fluent'
import {
  batchDeleteActivationCodes,
  deleteActivationCode,
  exportActivationCodes,
  generateActivationCodes,
  getActivationCodes,
  type ActivationCodeListParams,
  type ActivationCodePayload,
  type ActivationCodeRole,
  type GenerateActivationCodesPayload
} from '@/api/admin/activation'

type ActivationCodeStatus = 'unused' | 'used' | 'expired'

interface ActivationCodeFilter extends Record<string, unknown> {
  role: ActivationCodeRole | null
  status: ActivationCodeStatus | null
}

interface ActivationCodeRow {
  id: number | string
  code: string
  role: ActivationCodeRole
  status: ActivationCodeStatus
  usedBy: string
  expiresAt: string
}

interface GenerateForm {
  role: ActivationCodeRole
  count: number
  expiresAt: number | null
  remark: string
}

const roleOptions: SelectOption[] = [
  { label: '教师', value: 'teacher' },
  { label: '管理员', value: 'admin' }
]

const statusOptions: SelectOption[] = [
  { label: '未使用', value: 'unused' },
  { label: '已使用', value: 'used' },
  { label: '已过期', value: 'expired' }
]

const generateFormRef = ref<FormInst | null>(null)
const router = useRouter()
const showGenerateModal = ref(false)
const showGeneratedCodesModal = ref(false)
const generateLoading = ref(false)
const checkedRowKeys = ref<DataTableRowKey[]>([])
const generatedCodes = ref<string[]>([])
const generateForm = reactive<GenerateForm>({
  role: 'teacher',
  count: 10,
  expiresAt: null,
  remark: ''
})

const generateRules: FormRules = {
  role: {
    required: true,
    message: '请选择适用角色',
    trigger: ['blur', 'change']
  },
  count: {
    type: 'number',
    required: true,
    min: 1,
    max: 50,
    message: '生成数量需在 1 到 50 之间',
    trigger: ['blur', 'change']
  }
}

/**
 * 判断接口原始激活码状态。
 *
 * :param code: 接口返回的原始激活码。
 * :param now: 当前时间，用于判断是否过期。
 * :returns: 归一化后的状态。
 */
function getCodeStatus(code: ActivationCodePayload, now = new Date()): ActivationCodeStatus {
  if (code.is_used === true || code.used === true || code.used_at) return 'used'
  if (code.expires_at && new Date(code.expires_at) < now) return 'expired'
  return 'unused'
}

/**
 * 格式化日期文本。
 *
 * :param dateText: 接口返回的日期字符串。
 * :returns: 本地化日期文本。
 */
function formatDate(dateText?: string | null): string {
  if (!dateText) return '-'
  return new Date(dateText).toLocaleDateString('zh-CN')
}

/**
 * 归一化接口返回的激活码列表项。
 *
 * :param rawCode: 原始激活码 payload。
 * :param now: 当前时间。
 * :returns: 表格行数据。
 */
function normalizeActivationCodeRow(rawCode: ActivationCodePayload, now: Date): ActivationCodeRow {
  const role = rawCode.code_type || rawCode.role || 'teacher'
  return {
    id: rawCode.code_id || rawCode.id || rawCode.code || '',
    code: rawCode.code || '-',
    role,
    status: getCodeStatus(rawCode, now),
    usedBy: rawCode.used_by_username || rawCode.used_by || '',
    expiresAt: formatDate(rawCode.expires_at)
  }
}

/**
 * 构建激活码列表查询参数。
 *
 * :param query: 表格分页查询。
 * :param filters: 当前筛选条件。
 * :returns: 后端接口查询参数。
 */
function buildActivationCodeParams(
  query: { page: number; pageSize: number },
  filters: ActivationCodeFilter
): ActivationCodeListParams {
  const params: ActivationCodeListParams = {
    page: query.page,
    page_size: query.pageSize
  }

  if (filters.role) params.code_type = filters.role
  if (filters.status === 'used') params.is_used = true
  if (filters.status === 'unused') params.is_used = false
  if (filters.status === 'expired') params.expired = true
  return params
}

const table = useServerTable<ActivationCodeRow, ActivationCodeFilter>({
  filters: {
    role: null,
    status: null
  },
  onPaginationChange: clearSelection,
  async load(query, filters) {
    const response = await getActivationCodes(buildActivationCodeParams(query, filters))
    const now = new Date()
    const rows = Array.isArray(response.codes)
      ? response.codes.map(code => normalizeActivationCodeRow(code, now))
      : []
    return {
      rows,
      total: response.total ?? rows.length
    }
  }
})

/**
 * 获取状态标签类型。
 *
 * :param status: 激活码状态。
 * :returns: Naive Tag 类型。
 */
function getStatusType(status: ActivationCodeStatus): 'success' | 'info' | 'warning' {
  const statusTypeMap = {
    unused: 'success',
    used: 'info',
    expired: 'warning'
  } as const satisfies Record<ActivationCodeStatus, 'success' | 'info' | 'warning'>
  return statusTypeMap[status]
}

/**
 * 获取状态文案。
 *
 * :param status: 激活码状态。
 * :returns: 中文状态文本。
 */
function getStatusText(status: ActivationCodeStatus): string {
  return { unused: '未使用', used: '已使用', expired: '已过期' }[status]
}

/**
 * 渲染 Fluent 图标。
 *
 * :param component: 图标组件。
 * :returns: Naive 图标节点。
 */
function renderActionIcon(component: unknown) {
  return () => h(NIcon, null, { default: () => h(component as never) })
}

/**
 * 复制激活码。
 *
 * :param code: 激活码文本。
 * :returns: 无返回值。
 */
async function copyCode(code: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(code)
    appMessage.success('激活码已复制')
  } catch {
    appMessage.warning(`当前环境不支持自动复制，请手动复制激活码：${code}`)
  }
}

/**
 * 删除未使用的激活码。
 *
 * :param code: 激活码行数据。
 * :returns: 无返回值。
 */
async function deleteCode(code: ActivationCodeRow): Promise<void> {
  try {
    await appDialog.confirm('确定删除该激活码吗？', '删除确认', { type: 'warning' })
    await deleteActivationCode(code.id)
    appMessage.success('删除成功，系统将记录审计日志')
    await table.refresh()
  } catch (error) {
    if (error !== 'cancel') {
      console.error('删除激活码失败:', error)
      appMessage.error('删除激活码失败')
    }
  }
}

/**
 * 批量删除选中的未使用激活码。
 *
 * :returns: 无返回值。
 */
async function batchDeleteSelectedCodes(): Promise<void> {
  if (!checkedRowKeys.value.length) return
  try {
    await appDialog.confirm(
      `确定删除已选的 ${checkedRowKeys.value.length} 个未使用激活码吗？已使用的激活码会被后端自动保留。`,
      '批量删除确认',
      { type: 'warning' }
    )
    await batchDeleteActivationCodes(checkedRowKeys.value)
    appMessage.success('批量删除完成，系统将记录审计日志')
    clearSelection()
    await table.refresh()
  } catch (error) {
    if (error !== 'cancel') {
      console.error('批量删除激活码失败:', error)
      appMessage.error('批量删除激活码失败')
    }
  }
}

/**
 * 导出当前筛选条件下的激活码。
 *
 * :returns: 无返回值。
 */
async function exportCurrentCodes(): Promise<void> {
  try {
    const blob = await exportActivationCodes(buildActivationCodeParams(table.buildQuery(), table.filters))
    downloadFile(blob, 'activation-codes.csv')
  } catch (error) {
    console.error('导出激活码失败:', error)
    appMessage.error('导出激活码失败')
  }
}

const columns: DataTableColumns<ActivationCodeRow> = [
  { type: 'selection', fixed: 'left' },
  {
    title: '激活码',
    key: 'code',
    width: 300,
    render(row) {
      return h(NSpace, { align: 'center', wrap: false }, {
        default: () => [
          h(NCode, { code: row.code, wordWrap: false }),
          h(NButton, {
            size: 'small',
            text: true,
            type: 'primary',
            renderIcon: renderActionIcon(Copy24Regular),
            onClick: () => {
              void copyCode(row.code)
            }
          }, { default: () => '复制' })
        ]
      })
    }
  },
  {
    title: '适用角色',
    key: 'role',
    width: 120,
    render(row) {
      return h(NTag, null, { default: () => (row.role === 'teacher' ? '教师' : '管理员') })
    }
  },
  {
    title: '状态',
    key: 'status',
    width: 120,
    render(row) {
      return h(NTag, { type: getStatusType(row.status) }, { default: () => getStatusText(row.status) })
    }
  },
  {
    title: '使用者',
    key: 'usedBy',
    width: 150,
    render(row) {
      if (!row.usedBy || row.usedBy === '-') return '-'
      return h(NButton, {
        size: 'small',
        text: true,
        type: 'primary',
        onClick: () => {
          void openUsedByUser(row.usedBy)
        }
      }, { default: () => row.usedBy })
    }
  },
  {
    title: '过期时间',
    key: 'expiresAt',
    width: 180
  },
  {
    title: '操作',
    key: 'actions',
    width: 120,
    fixed: 'right',
    render(row) {
      const moreOptions: DropdownOption[] = [
        {
          label: '删除',
          key: 'delete',
          disabled: row.status === 'used'
        }
      ]
      return h(
        NDropdown,
        {
          trigger: 'click',
          options: moreOptions,
          onSelect: (key: string) => {
            if (key === 'delete') void deleteCode(row)
          }
        },
        {
          default: () => h(NButton, { size: 'small', text: true }, { default: () => '更多' })
        }
      )
    }
  }
]

/**
 * 生成表格行 key。
 *
 * :param row: 激活码表格行。
 * :returns: 行唯一标识。
 */
function rowKey(row: ActivationCodeRow): string | number {
  return row.id
}

/**
 * 筛选条件变更后回到第一页刷新。
 *
 * :returns: 无返回值。
 */
function handleFilterChange(): void {
  clearSelection()
  void table.resetAndRefresh()
}

/**
 * 重置激活码筛选。
 *
 * :returns: 无返回值。
 */
function resetFilter(): void {
  table.filters.role = null
  table.filters.status = null
  handleFilterChange()
}

/**
 * 更新当前选中激活码。
 *
 * :param keys: 表格选中 key。
 * :returns: 无返回值。
 */
function handleCheckedRowKeys(keys: DataTableRowKey[]): void {
  checkedRowKeys.value = keys
}

/**
 * 清空选中激活码。
 *
 * :returns: 无返回值。
 */
function clearSelection(): void {
  checkedRowKeys.value = []
}

/**
 * 打开生成激活码弹窗。
 *
 * :returns: 无返回值。
 */
function openGenerateModal(): void {
  showGenerateModal.value = true
}

/**
 * 重置生成表单。
 *
 * :returns: 无返回值。
 */
function resetGenerateForm(): void {
  Object.assign(generateForm, { role: 'teacher', count: 10, expiresAt: null, remark: '' })
  generateFormRef.value?.restoreValidation()
}

/**
 * 计算过期天数。
 *
 * :param expiresAt: 日期选择器时间戳。
 * :returns: 正数天数；未设置或已过期时返回 undefined。
 */
function getExpiresDays(expiresAt: number | null): number | undefined {
  if (!expiresAt) return undefined
  const diffDays = Math.ceil((expiresAt - Date.now()) / (1000 * 60 * 60 * 24))
  return diffDays > 0 ? diffDays : undefined
}

/**
 * 批量生成激活码。
 *
 * :returns: 无返回值。
 */
async function generateCodes(): Promise<void> {
  await generateFormRef.value?.validate()
  generateLoading.value = true

  try {
    const payload: GenerateActivationCodesPayload = {
      code_type: generateForm.role,
      count: generateForm.count
    }
    const expiresDays = getExpiresDays(generateForm.expiresAt)
    if (expiresDays) payload.expires_days = expiresDays
    if (generateForm.remark.trim()) payload.remark = generateForm.remark.trim()

    const response = await generateActivationCodes(payload)
    generatedCodes.value = Array.isArray(response.codes)
      ? response.codes.map(code => code.code || '').filter(Boolean)
      : []
    appMessage.success(`成功生成 ${generatedCodes.value.length || generateForm.count} 个激活码，系统将记录审计日志`)
    showGenerateModal.value = false
    if (generatedCodes.value.length) {
      showGeneratedCodesModal.value = true
    }
    await table.resetAndRefresh()
  } catch (error) {
    if (Array.isArray(error)) {
      return
    }
    console.error('生成激活码失败:', error)
    appMessage.error('生成激活码失败')
  } finally {
    generateLoading.value = false
  }
}

/**
 * 跳转到用户管理页并按使用者搜索。
 *
 * :param username: 激活码使用者用户名。
 * :returns: 无返回值。
 */
async function openUsedByUser(username: string): Promise<void> {
  await router.push({
    path: '/admin/users',
    query: { query: username }
  })
}

/**
 * 更新本次生成结果弹窗可见状态，关闭时清理一次性结果。
 *
 * :param value: 弹窗是否可见。
 * :returns: 无返回值。
 */
function handleGeneratedCodesVisible(value: boolean): void {
  showGeneratedCodesModal.value = value
  if (!value) {
    generatedCodes.value = []
  }
}

onMounted(() => {
  void table.refresh()
})
</script>

<style scoped>
.page-header {
  margin-bottom: 20px;
}

.header-content {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
}

.header-content h2 {
  margin: 0;
  font-size: 20px;
}

.header-content p {
  margin: 6px 0 0;
  color: var(--text-secondary);
}

.filter-select {
  width: 140px;
}

.full-width {
  width: 100%;
}

.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
}

@media (max-width: 720px) {
  .header-content {
    align-items: flex-start;
    flex-direction: column;
  }

  .filter-select {
    width: 100%;
  }
}
</style>
