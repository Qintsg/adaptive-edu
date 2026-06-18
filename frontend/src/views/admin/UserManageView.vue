<template>
  <div class="user-manage-view">
    <n-card class="page-header" shadow="never">
      <div class="header-content">
        <h2>用户管理</h2>
        <n-button type="primary" @click="openCreateDialog">
          <template #icon>
            <AppIcon name="Plus" />
          </template>
          添加用户
        </n-button>
      </div>
    </n-card>

    <n-card shadow="hover">
      <ToolbarRow>
        <template #start>
          <n-select
            v-model:value="table.filters.roleCode"
            placeholder="用户角色"
            clearable
            :options="roleOptions"
            class="role-filter"
            @update:value="handleFilterChange"
          />
          <n-input
            v-model:value="table.filters.keywordText"
            placeholder="搜索用户名 / 邮箱 / 手机号"
            clearable
            class="keyword-filter"
            @keyup.enter="handleFilterChange"
          />
          <n-button type="primary" @click="handleFilterChange">搜索</n-button>
          <n-button @click="resetFilter">重置</n-button>
        </template>
        <template #end>
          <n-button secondary @click="exportCurrentUsers">
            <template #icon>
              <AppIcon name="Download" />
            </template>
            导出当前筛选
          </n-button>
        </template>
      </ToolbarRow>

      <AdminTableBatchBar :selected-count="checkedRowKeys.length" @clear="clearSelection">
        <n-button size="small" secondary @click="batchSetSelectedUsersActive(true)">
          批量启用
        </n-button>
        <n-button size="small" secondary @click="batchSetSelectedUsersActive(false)">
          批量停用
        </n-button>
        <n-button size="small" type="error" secondary @click="batchDeleteSelectedUsers">
          批量删除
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
        :scroll-x="1220"
      />
    </n-card>

    <UserEditModal
      v-model:show="isUserDialogVisible"
      :model-value="userForm"
      :is-editing="isEditingUser"
      :loading="saveLoading"
      @submit="saveUser"
    />
    <ResetPasswordResultModal
      :show="isResetPasswordResultVisible"
      :password="generatedPassword"
      @update:show="handleResetPasswordResultVisible"
    />
  </div>
</template>

<script setup lang="ts">
/**
 * 管理端用户管理视图。
 *
 * :Project: adaptive-edu
 * :File: UserManageView.vue
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute } from 'vue-router'
import type { DataTableRowKey, SelectOption } from 'naive-ui'

import AdminTableBatchBar from '@/components/common/AdminTableBatchBar.vue'
import AppIcon from '@/components/common/AppIcon.vue'
import ToolbarRow from '@/components/common/ToolbarRow.vue'
import { useServerTable } from '@/composables/useServerTable'
import { downloadFile } from '@/utils/csv'
import { appDialog, appMessage } from '@/utils/feedback'
import {
  batchUpdateUserStatus,
  batchDeleteUsers,
  createUser,
  deleteUser as apiDeleteUser,
  disableUser,
  enableUser,
  exportUsers,
  getUsers,
  resetUserPassword,
  updateUser,
  type AdminUserMutationPayload
} from '@/api/admin/user'
import ResetPasswordResultModal from './users/ResetPasswordResultModal.vue'
import UserEditModal from './users/UserEditModal.vue'
import {
  buildDefaultUserForm,
  buildUserParams,
  normalizeUserRecord
} from './users/userModels'
import { createUserTableColumns } from './users/userTableColumns'
import type {
  AdminUserFilter,
  AdminUserForm,
  AdminUserRecord
} from './users/types'

const roleOptions: SelectOption[] = [
  { label: '学生', value: 'student' },
  { label: '教师', value: 'teacher' },
  { label: '管理员', value: 'admin' }
]

const saveLoading = ref(false)
const route = useRoute()
const isUserDialogVisible = ref(false)
const isResetPasswordResultVisible = ref(false)
const editingUserRecord = ref<AdminUserRecord | null>(null)
const checkedRowKeys = ref<DataTableRowKey[]>([])
const generatedPassword = ref('')
const isEditingUser = computed(() => Boolean(editingUserRecord.value?.userId))
const userForm = reactive<AdminUserForm>(buildDefaultUserForm())

const table = useServerTable<AdminUserRecord, AdminUserFilter>({
  filters: {
    roleCode: null,
    keywordText: ''
  },
  onPaginationChange: clearSelection,
  async load(query, filters) {
    const response = await getUsers(buildUserParams(query, filters))
    const records = Array.isArray(response.users)
      ? response.users.map(normalizeUserRecord)
      : []
    return {
      rows: records,
      total: response.total ?? records.length
    }
  }
})

const columns = createUserTableColumns({
  edit: editUser,
  resetPassword: (record) => {
    void resetPassword(record)
  },
  toggleStatus: (record) => {
    void toggleStatus(record)
  },
  delete: (record) => {
    void deleteUser(record)
  }
})

columns.unshift({ type: 'selection', fixed: 'left' })

/**
 * 生成表格行 key。
 *
 * :param row: 用户行。
 * :returns: 行唯一标识。
 */
function rowKey(row: AdminUserRecord): string {
  return row.userId
}

/**
 * 筛选变更后重置到第一页。
 *
 * :returns: 无返回值。
 */
function handleFilterChange(): void {
  clearSelection()
  void table.resetAndRefresh()
}

/**
 * 重置筛选条件。
 *
 * :returns: 无返回值。
 */
function resetFilter(): void {
  table.filters.roleCode = null
  table.filters.keywordText = ''
  handleFilterChange()
}

/**
 * 更新表格已选行。
 *
 * :param keys: Naive 表格选中行 key。
 * :returns: 无返回值。
 */
function handleCheckedRowKeys(keys: DataTableRowKey[]): void {
  checkedRowKeys.value = keys
}

/**
 * 清空批量选择。
 *
 * :returns: 无返回值。
 */
function clearSelection(): void {
  checkedRowKeys.value = []
}

/**
 * 打开创建用户弹窗。
 *
 * :returns: 无返回值。
 */
function openCreateDialog(): void {
  editingUserRecord.value = null
  Object.assign(userForm, buildDefaultUserForm())
  isUserDialogVisible.value = true
}

/**
 * 打开编辑用户弹窗。
 *
 * :param userRecord: 待编辑用户。
 * :returns: 无返回值。
 */
function editUser(userRecord: AdminUserRecord): void {
  editingUserRecord.value = { ...userRecord }
  Object.assign(userForm, {
    username: userRecord.username,
    realName: userRecord.realNameText,
    email: userRecord.emailText,
    phone: userRecord.phoneText,
    password: '',
    roleCode: userRecord.roleCode
  })
  isUserDialogVisible.value = true
}

/**
 * 确认角色变更的影响。
 *
 * :param nextForm: 下一个表单值。
 * :returns: 是否继续保存。
 */
async function confirmRoleChange(nextForm: AdminUserForm): Promise<boolean> {
  if (!editingUserRecord.value || editingUserRecord.value.roleCode === nextForm.roleCode) {
    return true
  }
  try {
    await appDialog.confirm(
      `确定将 ${editingUserRecord.value.username} 的角色变更为 ${getRoleDisplayName(nextForm.roleCode)} 吗？该用户下次登录后的路由和权限入口会随角色切换。`,
      '确认角色变更',
      { type: 'warning', confirmButtonText: '确认变更' }
    )
    return true
  } catch (error) {
    return error !== 'cancel'
  }
}

/**
 * 保存用户。
 *
 * :param nextForm: 弹窗提交的表单值。
 * :returns: 无返回值。
 */
async function saveUser(nextForm: AdminUserForm): Promise<void> {
  if (!await confirmRoleChange(nextForm)) return
  saveLoading.value = true
  try {
    const userPayload: AdminUserMutationPayload = {
      username: nextForm.username.trim(),
      real_name: nextForm.realName.trim(),
      email: nextForm.email.trim(),
      phone: nextForm.phone.trim(),
      role: nextForm.roleCode
    }
    if (nextForm.password.trim()) {
      userPayload.password = nextForm.password.trim()
    }

    if (editingUserRecord.value?.userId) {
      await updateUser(editingUserRecord.value.userId, userPayload)
    } else {
      await createUser(userPayload)
    }

    appMessage.success(editingUserRecord.value?.userId ? '用户更新成功，系统将记录审计日志' : '用户创建成功，系统将记录审计日志')
    isUserDialogVisible.value = false
    await table.refresh()
  } catch (error) {
    if (Array.isArray(error)) return
    console.error('保存用户失败:', error)
    appMessage.error('保存用户失败')
  } finally {
    saveLoading.value = false
  }
}

/**
 * 切换用户启用状态。
 *
 * :param userRecord: 目标用户。
 * :returns: 无返回值。
 */
async function toggleStatus(userRecord: AdminUserRecord): Promise<void> {
  try {
    const nextStatusText = userRecord.statusText === 'active' ? '停用' : '启用'
    await appDialog.confirm(
      `确定${nextStatusText}用户 ${userRecord.username} 吗？该操作会影响其登录和访问权限。`,
      `${nextStatusText}用户确认`,
      { type: 'warning', confirmButtonText: nextStatusText }
    )
    if (userRecord.statusText === 'active') {
      await disableUser(userRecord.userId)
    } else {
      await enableUser(userRecord.userId)
    }
    appMessage.success(`用户已${nextStatusText}，系统将记录审计日志`)
    await table.refresh()
  } catch (error) {
    if (error !== 'cancel') {
      console.error('更新状态失败:', error)
      appMessage.error('更新状态失败')
    }
  }
}

/**
 * 重置用户密码并一次性展示临时密码。
 *
 * :param userRecord: 目标用户。
 * :returns: 无返回值。
 */
async function resetPassword(userRecord: AdminUserRecord): Promise<void> {
  try {
    await appDialog.confirm(
      `确定为 ${userRecord.username} 生成新的临时密码吗？旧密码将立即失效。`,
      '重置密码确认',
      { type: 'warning', confirmButtonText: '重置密码' }
    )
    const response = await resetUserPassword(userRecord.userId)
    generatedPassword.value = response.new_password || ''
    if (generatedPassword.value) {
      isResetPasswordResultVisible.value = true
    }
    appMessage.success('密码已重置，系统将记录审计日志')
  } catch (error) {
    if (error !== 'cancel') {
      console.error('重置密码失败:', error)
      appMessage.error('重置密码失败')
    }
  }
}

/**
 * 更新临时密码弹窗可见状态，关闭时清理一次性密码。
 *
 * :param value: 弹窗是否可见。
 * :returns: 无返回值。
 */
function handleResetPasswordResultVisible(value: boolean): void {
  isResetPasswordResultVisible.value = value
  if (!value) {
    generatedPassword.value = ''
  }
}

/**
 * 删除用户。
 *
 * :param userRecord: 目标用户。
 * :returns: 无返回值。
 */
async function deleteUser(userRecord: AdminUserRecord): Promise<void> {
  try {
    await appDialog.confirm('确定删除该用户吗？此操作不可恢复。', '删除确认', { type: 'warning' })
    await apiDeleteUser(userRecord.userId)
    appMessage.success('删除成功，系统将记录审计日志')
    await table.refresh()
  } catch (error) {
    if (error !== 'cancel') {
      console.error('删除用户失败:', error)
      appMessage.error('删除用户失败')
    }
  }
}

/**
 * 批量启用或停用当前选中的用户。
 *
 * :param isActive: true 启用，false 停用。
 * :returns: 无返回值。
 */
async function batchSetSelectedUsersActive(isActive: boolean): Promise<void> {
  if (!checkedRowKeys.value.length) return
  const actionText = isActive ? '启用' : '停用'
  try {
    await appDialog.confirm(
      `确定${actionText}已选的 ${checkedRowKeys.value.length} 个用户吗？当前管理员账号会被后端自动排除。`,
      `批量${actionText}确认`,
      { type: 'warning', confirmButtonText: actionText }
    )
    const result = await batchUpdateUserStatus(checkedRowKeys.value, isActive)
    appMessage.success(`已${actionText} ${result.updated_count ?? 0} 个用户，系统将记录审计日志`)
    clearSelection()
    await table.refresh()
  } catch (error) {
    if (error !== 'cancel') {
      console.error(`批量${actionText}用户失败:`, error)
      appMessage.error(`批量${actionText}用户失败`)
    }
  }
}

/**
 * 批量删除当前选中的用户。
 *
 * :returns: 无返回值。
 */
async function batchDeleteSelectedUsers(): Promise<void> {
  if (!checkedRowKeys.value.length) return
  try {
    await appDialog.confirm(
      `确定删除已选的 ${checkedRowKeys.value.length} 个用户吗？此操作不可恢复。`,
      '批量删除确认',
      { type: 'warning' }
    )
    await batchDeleteUsers(checkedRowKeys.value)
    appMessage.success('批量删除成功，系统将记录审计日志')
    clearSelection()
    await table.refresh()
  } catch (error) {
    if (error !== 'cancel') {
      console.error('批量删除用户失败:', error)
      appMessage.error('批量删除用户失败')
    }
  }
}

/**
 * 获取角色展示名。
 *
 * :param roleCode: 用户角色。
 * :returns: 中文角色名。
 */
function getRoleDisplayName(roleCode: AdminUserForm['roleCode']): string {
  return roleOptions.find(option => option.value === roleCode)?.label?.toString() ?? roleCode
}

/**
 * 导出当前筛选条件下的用户 CSV。
 *
 * :returns: 无返回值。
 */
async function exportCurrentUsers(): Promise<void> {
  try {
    const blob = await exportUsers({ ...buildUserParams(table.buildQuery(), table.filters), format: 'csv' })
    downloadFile(blob, 'admin-users.csv')
  } catch (error) {
    console.error('导出用户失败:', error)
    appMessage.error('导出用户失败')
  }
}

onMounted(() => {
  const queryText = route.query.query
  if (typeof queryText === 'string' && queryText.trim()) {
    table.filters.keywordText = queryText.trim()
  }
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

.role-filter {
  width: 130px;
}

.keyword-filter {
  width: 240px;
}

@media (max-width: 720px) {
  .header-content {
    align-items: flex-start;
    flex-direction: column;
  }

  .role-filter,
  .keyword-filter {
    width: 100%;
  }
}
</style>
