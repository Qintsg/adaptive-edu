<template>
  <div class="course-manage-view">
    <n-card class="page-header" shadow="never">
      <div class="header-content">
        <h2>课程管理</h2>
        <n-button type="primary" @click="handleAdd">
          <template #icon>
            <AppIcon name="Plus" />
          </template>
          创建课程
        </n-button>
      </div>
    </n-card>

    <n-card shadow="hover">
      <ToolbarRow>
        <template #start>
          <n-input
            v-model:value="table.filters.keyword"
            placeholder="搜索课程"
            clearable
            class="keyword-filter"
            @keyup.enter="handleFilterChange"
          />
          <n-select
            v-model:value="table.filters.teacherId"
            placeholder="负责教师"
            clearable
            :options="teacherOptions"
            class="teacher-filter"
            @update:value="handleFilterChange"
          />
          <n-button type="primary" @click="handleFilterChange">搜索</n-button>
          <n-button @click="resetFilter">重置</n-button>
        </template>
      </ToolbarRow>

      <AdminTableBatchBar :selected-count="checkedRowKeys.length" @clear="clearSelection">
        <n-button size="small" secondary @click="exportSelectedCourses">
          导出所选 CSV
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
      />
    </n-card>

    <n-modal
      v-model:show="dialogVisible"
      preset="card"
      :title="isEdit ? '编辑课程' : '创建课程'"
      :style="{ width: '500px', maxWidth: 'calc(100vw - 32px)' }"
      @after-leave="resetCourseForm"
    >
      <n-form ref="courseFormRef" :model="form" :rules="courseRules" label-placement="top">
        <n-form-item label="课程名称" path="name">
          <n-input v-model:value="form.name" />
        </n-form-item>
        <n-form-item label="课程描述">
          <n-input v-model:value="form.description" type="textarea" />
        </n-form-item>
        <n-form-item label="负责教师">
          <n-select v-model:value="form.teacherId" :options="teacherOptions" clearable />
        </n-form-item>
        <n-form-item v-if="isEdit" label="状态">
          <n-switch v-model:value="form.isPublic">
            <template #checked>发布</template>
            <template #unchecked>草稿</template>
          </n-switch>
        </n-form-item>
      </n-form>
      <template #footer>
        <div class="modal-footer">
          <n-button @click="dialogVisible = false">取消</n-button>
          <n-button type="primary" @click="submitForm">确定</n-button>
        </div>
      </template>
    </n-modal>

    <n-modal
      v-model:show="assignDialogVisible"
      preset="card"
      title="分配教师"
      :style="{ width: '400px', maxWidth: 'calc(100vw - 32px)' }"
    >
      <n-form label-placement="top">
        <n-form-item label="选择教师">
          <n-select v-model:value="assignTeacherId" :options="teacherOptions" />
        </n-form-item>
      </n-form>
      <template #footer>
        <div class="modal-footer">
          <n-button @click="assignDialogVisible = false">取消</n-button>
          <n-button type="primary" @click="submitAssign">确定</n-button>
        </div>
      </template>
    </n-modal>
  </div>
</template>

<script setup lang="ts">
/**
 * 管理端课程管理视图。
 *
 * :Project: adaptive-edu
 * :File: CourseManageView.vue
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import { computed, h, onMounted, reactive, ref } from 'vue'
import {
  NButton,
  NDropdown,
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
import { buildCsv, downloadFile } from '@/utils/csv'
import { appDialog, appMessage } from '@/utils/feedback'
import {
  assignCourseTeacher,
  createCourse,
  deleteCourse as apiDeleteCourse,
  getAllCourses,
  updateCourse,
  type AdminCourseListParams,
  type AdminCourseMutationPayload,
  type AdminCoursePayload
} from '@/api/admin/course'
import { getUsers } from '@/api/admin/user'

interface TeacherSummary {
  id: number | string
  username: string
  realName: string
  displayName: string
}

interface CourseFilter extends Record<string, unknown> {
  keyword: string
  teacherId: number | string | null
}

interface CourseRow {
  id: number | string
  name: string
  description: string
  teacherId: number | string | null
  teacherName: string
  studentCount: number
  isPublic: boolean
  createdAt: string
}

interface CourseForm {
  id: number | string | null
  name: string
  description: string
  teacherId: number | string | null
  isPublic: boolean
}

const teachers = ref<TeacherSummary[]>([])
const teacherOptions = computed<SelectOption[]>(() => teachers.value.map(teacher => ({
  label: teacher.displayName,
  value: teacher.id
})))
const dialogVisible = ref(false)
const assignDialogVisible = ref(false)
const assignCourseId = ref<number | string | null>(null)
const assignTeacherId = ref<number | string | null>(null)
const courseFormRef = ref<FormInst | null>(null)
const checkedRowKeys = ref<DataTableRowKey[]>([])
const form = reactive<CourseForm>(buildDefaultCourseForm())
const isEdit = computed(() => Boolean(form.id))

const courseRules: FormRules = {
  name: {
    required: true,
    message: '请输入课程名称',
    trigger: ['input', 'blur']
  }
}

/**
 * 构造默认课程表单。
 *
 * :returns: 课程表单默认值。
 */
function buildDefaultCourseForm(): CourseForm {
  return { id: null, name: '', description: '', teacherId: null, isPublic: true }
}

/**
 * 收敛文本。
 *
 * :param value: 任意值。
 * :returns: 文本。
 */
function normalizeText(value: unknown): string {
  if (value === null || value === undefined) return ''
  return String(value).trim()
}

/**
 * 收敛布尔值。
 *
 * :param value: 任意值。
 * :param defaultValue: 默认值。
 * :returns: 布尔值。
 */
function normalizeBoolean(value: unknown, defaultValue = false): boolean {
  if (typeof value === 'boolean') return value
  if (typeof value === 'number') return value !== 0
  if (typeof value === 'string') {
    const normalizedValue = value.trim().toLowerCase()
    if (['true', '1', 'yes', 'published'].includes(normalizedValue)) return true
    if (['false', '0', 'no', 'draft'].includes(normalizedValue)) return false
  }
  return defaultValue
}

/**
 * 格式化日期。
 *
 * :param dateText: 日期文本。
 * :returns: 本地化日期。
 */
function formatDate(dateText: unknown): string {
  const text = normalizeText(dateText)
  if (!text) return '-'
  const parsedDate = new Date(text)
  return Number.isNaN(parsedDate.getTime()) ? '-' : parsedDate.toLocaleString('zh-CN')
}

/**
 * 收敛教师摘要。
 *
 * :param value: 原始教师 payload。
 * :param index: 回退序号。
 * :returns: 教师摘要。
 */
function normalizeTeacherSummary(value: unknown, index: number): TeacherSummary {
  const teacher = value && typeof value === 'object' ? value as Record<string, unknown> : {}
  const teacherId = teacher.user_id ?? teacher.id ?? index
  const displayName = normalizeText(teacher.real_name ?? teacher.username) || '未命名教师'
  return {
    id: typeof teacherId === 'number' || typeof teacherId === 'string' ? teacherId : index,
    username: normalizeText(teacher.username),
    realName: normalizeText(teacher.real_name),
    displayName
  }
}

/**
 * 收敛课程摘要。
 *
 * :param course: 原始课程 payload。
 * :param index: 回退序号。
 * :returns: 课程表格行。
 */
function normalizeCourseSummary(course: AdminCoursePayload, index: number): CourseRow {
  const studentCount = Number(course.student_count)
  return {
    id: course.id ?? course.course_id ?? index,
    name: normalizeText(course.name ?? course.course_name) || '未命名课程',
    description: normalizeText(course.description ?? course.course_description),
    teacherId: course.teacher_id ?? null,
    teacherName: normalizeText(course.teacher_name),
    studentCount: Number.isFinite(studentCount) ? studentCount : 0,
    isPublic: normalizeBoolean(course.is_public),
    createdAt: formatDate(course.created_at)
  }
}

/**
 * 构建课程查询参数。
 *
 * :param query: 分页查询。
 * :param filters: 筛选条件。
 * :returns: 后端查询参数。
 */
function buildCourseParams(query: { page: number; pageSize: number }, filters: CourseFilter): AdminCourseListParams {
  const params: AdminCourseListParams = {
    page: query.page,
    page_size: query.pageSize
  }
  if (normalizeText(filters.keyword)) params.keyword = normalizeText(filters.keyword)
  if (filters.teacherId) params.teacher_id = filters.teacherId
  return params
}

const table = useServerTable<CourseRow, CourseFilter>({
  filters: { keyword: '', teacherId: null },
  onPaginationChange: clearSelection,
  async load(query, filters) {
    const response = await getAllCourses(buildCourseParams(query, filters))
    const rows = Array.isArray(response.courses)
      ? response.courses.map((course, index) => normalizeCourseSummary(course, index))
      : []
    return { rows, total: response.total ?? rows.length }
  }
})

const columns: DataTableColumns<CourseRow> = [
  { type: 'selection', fixed: 'left' },
  { title: '课程名称', key: 'name', minWidth: 180 },
  {
    title: '负责教师',
    key: 'teacherName',
    width: 140,
    render: row => row.teacherName || '未分配'
  },
  { title: '学生数', key: 'studentCount', width: 100 },
  {
    title: '状态',
    key: 'isPublic',
    width: 110,
    render(row) {
      return h(NTag, { type: row.isPublic ? 'success' : 'info' }, {
        default: () => (row.isPublic ? '已发布' : '草稿')
      })
    }
  },
  { title: '创建时间', key: 'createdAt', width: 180 },
  {
    title: '操作',
    key: 'actions',
    width: 230,
    fixed: 'right',
    render(row) {
      const moreOptions: DropdownOption[] = [
        { label: '分配教师', key: 'assign' },
        { label: '删除', key: 'delete' }
      ]
      return h(NSpace, { size: 6, wrap: false }, {
        default: () => [
          h(NButton, { size: 'small', text: true, type: 'primary', onClick: () => handleEdit(row) }, { default: () => '编辑' }),
          h(
            NDropdown,
            {
              trigger: 'click',
              options: moreOptions,
              onSelect: (key: string) => {
                if (key === 'assign') handleAssignTeacher(row)
                if (key === 'delete') void deleteCourse(row)
              }
            },
            {
              default: () => h(NButton, { size: 'small', text: true }, { default: () => '更多' })
            }
          )
        ]
      })
    }
  }
]

/**
 * 生成表格行 key。
 *
 * :param row: 课程行。
 * :returns: 行唯一标识。
 */
function rowKey(row: CourseRow): number | string {
  return row.id
}

/**
 * 加载教师选项。
 *
 * :returns: 无返回值。
 */
async function loadTeachers(): Promise<void> {
  try {
    const teacherResponse = await getUsers({ role: 'teacher', page: 1, size: 100 })
    teachers.value = Array.isArray(teacherResponse.users)
      ? teacherResponse.users.map((teacher, index) => normalizeTeacherSummary(teacher, index))
      : []
  } catch (error) {
    console.error('获取教师列表失败:', error)
    teachers.value = []
  }
}

/**
 * 筛选变更后刷新。
 *
 * :returns: 无返回值。
 */
function handleFilterChange(): void {
  clearSelection()
  void table.resetAndRefresh()
}

/**
 * 重置课程筛选。
 *
 * :returns: 无返回值。
 */
function resetFilter(): void {
  table.filters.keyword = ''
  table.filters.teacherId = null
  handleFilterChange()
}

/**
 * 更新当前选中课程。
 *
 * :param keys: 表格选中 key。
 * :returns: 无返回值。
 */
function handleCheckedRowKeys(keys: DataTableRowKey[]): void {
  checkedRowKeys.value = keys
}

/**
 * 清空选中课程。
 *
 * :returns: 无返回值。
 */
function clearSelection(): void {
  checkedRowKeys.value = []
}

/**
 * 打开创建课程弹窗。
 *
 * :returns: 无返回值。
 */
function handleAdd(): void {
  Object.assign(form, buildDefaultCourseForm())
  dialogVisible.value = true
}

/**
 * 打开编辑课程弹窗。
 *
 * :param row: 目标课程。
 * :returns: 无返回值。
 */
function handleEdit(row: CourseRow): void {
  Object.assign(form, row)
  dialogVisible.value = true
}

/**
 * 打开分配教师弹窗。
 *
 * :param row: 目标课程。
 * :returns: 无返回值。
 */
function handleAssignTeacher(row: CourseRow): void {
  assignCourseId.value = row.id
  assignTeacherId.value = row.teacherId
  assignDialogVisible.value = true
}

/**
 * 提交教师分配。
 *
 * :returns: 无返回值。
 */
async function submitAssign(): Promise<void> {
  if (!assignTeacherId.value || !assignCourseId.value) {
    appMessage.warning('请选择教师')
    return
  }
  try {
    await assignCourseTeacher(assignCourseId.value, assignTeacherId.value)
    appMessage.success('分配成功')
    assignDialogVisible.value = false
    await table.refresh()
  } catch {
    appMessage.error('分配失败')
  }
}

/**
 * 构建课程保存 payload。
 *
 * :returns: 后端课程 payload。
 */
function buildCoursePayload(): AdminCourseMutationPayload {
  return {
    course_name: normalizeText(form.name),
    course_description: normalizeText(form.description),
    teacher_id: form.teacherId,
    is_public: form.isPublic
  }
}

/**
 * 提交课程表单。
 *
 * :returns: 无返回值。
 */
async function submitForm(): Promise<void> {
  await courseFormRef.value?.validate()
  const payload = buildCoursePayload()
  try {
    if (form.id) {
      await updateCourse(form.id, payload)
      appMessage.success('更新成功')
    } else {
      await createCourse(payload)
      appMessage.success('创建成功')
    }
    dialogVisible.value = false
    await table.refresh()
  } catch {
    appMessage.error(form.id ? '更新失败' : '创建失败')
  }
}

/**
 * 删除课程。
 *
 * :param course: 目标课程。
 * :returns: 无返回值。
 */
async function deleteCourse(course: CourseRow): Promise<void> {
  try {
    await appDialog.confirm('确定删除该课程吗？', '提示', { type: 'warning' })
    await apiDeleteCourse(course.id)
    appMessage.success('删除成功')
    await table.refresh()
  } catch (error) {
    if (error !== 'cancel') appMessage.error('删除失败')
  }
}

/**
 * 导出当前页选中的课程。
 *
 * :returns: 无返回值。
 */
function exportSelectedCourses(): void {
  const selectedIds = new Set(checkedRowKeys.value)
  const selectedRows = table.rows.value.filter(row => selectedIds.has(row.id))
  if (!selectedRows.length) {
    appMessage.warning('请先选择课程')
    return
  }
  const csv = buildCsv(
    ['课程名称', '负责教师', '学生数', '状态', '创建时间'],
    selectedRows.map(row => [
      row.name,
      row.teacherName || '未分配',
      row.studentCount,
      row.isPublic ? '已发布' : '草稿',
      row.createdAt
    ])
  )
  downloadFile(csv, 'admin-courses-selected.csv')
}

/**
 * 重置课程表单。
 *
 * :returns: 无返回值。
 */
function resetCourseForm(): void {
  Object.assign(form, buildDefaultCourseForm())
  courseFormRef.value?.restoreValidation()
}

onMounted(() => {
  void loadTeachers()
  void table.refresh()
})
</script>

<style scoped>
.page-header {
  margin-bottom: 20px;
}

.header-content,
.modal-footer {
  display: flex;
  gap: 12px;
}

.header-content {
  justify-content: space-between;
  align-items: center;
}

.header-content h2 {
  margin: 0;
  font-size: 20px;
}

.keyword-filter {
  width: 220px;
}

.teacher-filter {
  width: 170px;
}

.modal-footer {
  justify-content: flex-end;
}
</style>
