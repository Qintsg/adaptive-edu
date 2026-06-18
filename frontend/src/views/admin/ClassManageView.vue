<template>
  <div class="class-manage-view">
    <n-card class="page-header" shadow="never">
      <div class="header-content">
        <h2>班级管理</h2>
        <n-button type="primary" @click="handleAddClass">
          <template #icon>
            <AppIcon name="Plus" />
          </template>
          创建班级
        </n-button>
      </div>
    </n-card>

    <n-card shadow="hover">
      <ToolbarRow>
        <template #start>
          <n-input
            v-model:value="table.filters.keyword"
            placeholder="搜索班级"
            clearable
            class="keyword-filter"
            @keyup.enter="handleFilterChange"
          />
          <n-select
            v-model:value="table.filters.courseId"
            placeholder="关联课程"
            clearable
            :options="courseSelectOptions"
            class="course-filter"
            @update:value="handleFilterChange"
          />
          <n-button type="primary" @click="handleFilterChange">搜索</n-button>
          <n-button @click="resetFilter">重置</n-button>
        </template>
      </ToolbarRow>

      <AdminTableBatchBar :selected-count="checkedRowKeys.length" @clear="clearSelection">
        <n-button size="small" secondary @click="exportSelectedClasses">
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
        :scroll-x="900"
      />
    </n-card>

    <n-modal
      v-model:show="classDialogVisible"
      preset="card"
      :title="isEditClass ? '编辑班级' : '创建班级'"
      :style="{ width: '480px', maxWidth: 'calc(100vw - 32px)' }"
      @after-leave="resetClassForm"
    >
      <n-form ref="classFormRef" :model="classForm" :rules="classRules" label-placement="top">
        <n-form-item label="班级名称" path="name">
          <n-input v-model:value="classForm.name" placeholder="请输入班级名称" />
        </n-form-item>
        <n-form-item label="关联课程">
          <n-select v-model:value="classForm.courseId" :options="courseSelectOptions" clearable />
        </n-form-item>
        <n-form-item label="描述">
          <n-input v-model:value="classForm.description" type="textarea" placeholder="班级描述（可选）" />
        </n-form-item>
      </n-form>
      <template #footer>
        <div class="modal-footer">
          <n-button @click="classDialogVisible = false">取消</n-button>
          <n-button type="primary" @click="submitClassForm">确定</n-button>
        </div>
      </template>
    </n-modal>

    <n-drawer v-model:show="detailDrawerVisible" width="40%" display-directive="if">
      <n-drawer-content title="班级详情" closable>
        <n-descriptions v-if="selectedClass" :column="1" bordered>
          <n-descriptions-item label="班级名称">{{ selectedClass.name }}</n-descriptions-item>
          <n-descriptions-item label="关联课程">{{ selectedClass.course }}</n-descriptions-item>
          <n-descriptions-item label="授课教师">{{ selectedClass.teacherName || '-' }}</n-descriptions-item>
          <n-descriptions-item label="学生人数">{{ selectedClass.studentCount ?? 0 }}</n-descriptions-item>
          <n-descriptions-item label="创建时间">{{ selectedClass.createdAt }}</n-descriptions-item>
        </n-descriptions>
      </n-drawer-content>
    </n-drawer>
  </div>
</template>

<script setup lang="ts">
/**
 * 管理端班级管理视图。
 *
 * :Project: adaptive-edu
 * :File: ClassManageView.vue
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import { computed, h, onMounted, reactive, ref } from 'vue'
import {
  NButton,
  NDropdown,
  NSpace,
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
  createClass,
  deleteClass as apiDeleteClass,
  getClassList,
  updateClass,
  type AdminClassListParams,
  type AdminClassMutationPayload,
  type AdminClassPayload
} from '@/api/admin/class'
import { getAllCourses, type AdminCoursePayload } from '@/api/admin/course'

interface CourseOption {
  id: number | string
  name: string
}

interface ClassFilter extends Record<string, unknown> {
  keyword: string
  courseId: number | string | null
}

interface ClassRow {
  id: number | string
  name: string
  course: string
  teacherName: string
  studentCount: number
  createdAt: string
  courseId: number | string | null
  description: string
}

interface ClassForm {
  id: number | string | null
  name: string
  courseId: number | string | null
  description: string
}

const courseOptions = ref<CourseOption[]>([])
const courseSelectOptions = computed<SelectOption[]>(() => courseOptions.value.map(course => ({
  label: course.name,
  value: course.id
})))
const classDialogVisible = ref(false)
const classFormRef = ref<FormInst | null>(null)
const isEditClass = computed(() => Boolean(classForm.id))
const classForm = reactive<ClassForm>(buildDefaultClassForm())
const detailDrawerVisible = ref(false)
const selectedClass = ref<ClassRow | null>(null)
const checkedRowKeys = ref<DataTableRowKey[]>([])

const classRules: FormRules = {
  name: {
    required: true,
    message: '请输入班级名称',
    trigger: ['input', 'blur']
  }
}

/**
 * 构造默认班级表单。
 *
 * :returns: 班级表单默认值。
 */
function buildDefaultClassForm(): ClassForm {
  return { id: null, name: '', courseId: null, description: '' }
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
 * 收敛课程选项。
 *
 * :param course: 课程 payload。
 * :param index: 回退序号。
 * :returns: 课程选项。
 */
function normalizeCourseOption(course: AdminCoursePayload, index: number): CourseOption {
  return {
    id: course.course_id ?? course.id ?? index,
    name: normalizeText(course.course_name ?? course.name) || '未命名课程'
  }
}

/**
 * 收敛班级摘要。
 *
 * :param classItem: 班级 payload。
 * :param index: 回退序号。
 * :returns: 班级行。
 */
function normalizeClassSummary(classItem: AdminClassPayload, index: number): ClassRow {
  const studentCount = Number(classItem.student_count)
  return {
    id: classItem.id ?? classItem.class_id ?? index,
    name: normalizeText(classItem.name ?? classItem.class_name) || '未命名班级',
    course: normalizeText(classItem.course ?? classItem.course_name) || '未关联课程',
    teacherName: normalizeText(classItem.teacher_name) || '-',
    studentCount: Number.isFinite(studentCount) ? studentCount : 0,
    createdAt: formatDate(classItem.created_at),
    courseId: classItem.course_id ?? null,
    description: normalizeText(classItem.description)
  }
}

/**
 * 构建班级查询参数。
 *
 * :param query: 分页查询。
 * :param filters: 筛选条件。
 * :returns: 后端查询参数。
 */
function buildClassParams(query: { page: number; pageSize: number }, filters: ClassFilter): AdminClassListParams {
  const params: AdminClassListParams = {
    page: query.page,
    page_size: query.pageSize
  }
  if (filters.keyword.trim()) params.keyword = filters.keyword.trim()
  if (filters.courseId) params.course_id = filters.courseId
  return params
}

const table = useServerTable<ClassRow, ClassFilter>({
  filters: { keyword: '', courseId: null },
  onPaginationChange: clearSelection,
  async load(query, filters) {
    const response = await getClassList(buildClassParams(query, filters))
    const rows = Array.isArray(response.classes)
      ? response.classes.map((classItem, index) => normalizeClassSummary(classItem, index))
      : []
    return { rows, total: response.total ?? rows.length }
  }
})

const columns: DataTableColumns<ClassRow> = [
  { type: 'selection', fixed: 'left' },
  { title: '班级名称', key: 'name', minWidth: 160 },
  { title: '关联课程', key: 'course', width: 180 },
  {
    title: '授课教师',
    key: 'teacherName',
    width: 130,
    render: row => row.teacherName || '-'
  },
  { title: '学生数', key: 'studentCount', width: 100 },
  { title: '创建时间', key: 'createdAt', width: 180 },
  {
    title: '操作',
    key: 'actions',
    width: 200,
    fixed: 'right',
    render(row) {
      const moreOptions: DropdownOption[] = [
        { label: '编辑', key: 'edit' },
        { label: '删除', key: 'delete' }
      ]
      return h(NSpace, { size: 6, wrap: false }, {
        default: () => [
          h(NButton, { size: 'small', text: true, type: 'primary', onClick: () => viewClassDetail(row) }, { default: () => '查看' }),
          h(
            NDropdown,
            {
              trigger: 'click',
              options: moreOptions,
              onSelect: (key: string) => {
                if (key === 'edit') handleEditClass(row)
                if (key === 'delete') void deleteClass(row)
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
 * 表格行 key。
 *
 * :param row: 班级行。
 * :returns: 唯一标识。
 */
function rowKey(row: ClassRow): number | string {
  return row.id
}

/**
 * 加载课程选项。
 *
 * :returns: 无返回值。
 */
async function loadCourseOptions(): Promise<void> {
  try {
    const response = await getAllCourses({ page: 1, page_size: 100 })
    courseOptions.value = Array.isArray(response.courses)
      ? response.courses.map((course, index) => normalizeCourseOption(course, index))
      : []
  } catch {
    courseOptions.value = []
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
 * 重置班级筛选。
 *
 * :returns: 无返回值。
 */
function resetFilter(): void {
  table.filters.keyword = ''
  table.filters.courseId = null
  handleFilterChange()
}

/**
 * 更新当前选中班级。
 *
 * :param keys: 表格选中 key。
 * :returns: 无返回值。
 */
function handleCheckedRowKeys(keys: DataTableRowKey[]): void {
  checkedRowKeys.value = keys
}

/**
 * 清空选中班级。
 *
 * :returns: 无返回值。
 */
function clearSelection(): void {
  checkedRowKeys.value = []
}

/**
 * 删除班级。
 *
 * :param classRow: 班级行。
 * :returns: 无返回值。
 */
async function deleteClass(classRow: ClassRow): Promise<void> {
  try {
    await appDialog.confirm('确定删除该班级吗？', '删除确认', { type: 'warning' })
    await apiDeleteClass(classRow.id)
    appMessage.success('删除成功')
    await table.refresh()
  } catch (error) {
    if (error !== 'cancel') {
      console.error('删除失败:', error)
      appMessage.error('删除失败')
    }
  }
}

/**
 * 打开创建班级弹窗。
 *
 * :returns: 无返回值。
 */
function handleAddClass(): void {
  Object.assign(classForm, buildDefaultClassForm())
  classDialogVisible.value = true
}

/**
 * 打开编辑班级弹窗。
 *
 * :param row: 班级行。
 * :returns: 无返回值。
 */
function handleEditClass(row: ClassRow): void {
  Object.assign(classForm, {
    id: row.id,
    name: row.name,
    courseId: row.courseId,
    description: row.description
  })
  classDialogVisible.value = true
}

/**
 * 查看班级详情。
 *
 * :param row: 班级行。
 * :returns: 无返回值。
 */
function viewClassDetail(row: ClassRow): void {
  selectedClass.value = row
  detailDrawerVisible.value = true
}

/**
 * 构建班级保存 payload。
 *
 * :returns: 后端班级 payload。
 */
function buildClassPayload(): AdminClassMutationPayload {
  return {
    class_name: normalizeText(classForm.name),
    course_id: classForm.courseId,
    description: normalizeText(classForm.description)
  }
}

/**
 * 提交班级表单。
 *
 * :returns: 无返回值。
 */
async function submitClassForm(): Promise<void> {
  await classFormRef.value?.validate()
  const payload = buildClassPayload()
  try {
    if (classForm.id) {
      await updateClass(classForm.id, payload)
      appMessage.success('更新成功')
    } else {
      await createClass(payload)
      appMessage.success('创建成功')
    }
    classDialogVisible.value = false
    await table.refresh()
  } catch {
    appMessage.error(classForm.id ? '更新失败' : '创建失败')
  }
}

/**
 * 重置班级表单。
 *
 * :returns: 无返回值。
 */
function resetClassForm(): void {
  Object.assign(classForm, buildDefaultClassForm())
  classFormRef.value?.restoreValidation()
}

/**
 * 导出当前页选中的班级。
 *
 * :returns: 无返回值。
 */
function exportSelectedClasses(): void {
  const selectedIds = new Set(checkedRowKeys.value)
  const selectedRows = table.rows.value.filter(row => selectedIds.has(row.id))
  if (!selectedRows.length) {
    appMessage.warning('请先选择班级')
    return
  }
  const csv = buildCsv(
    ['班级名称', '关联课程', '授课教师', '学生数', '创建时间'],
    selectedRows.map(row => [
      row.name,
      row.course,
      row.teacherName || '-',
      row.studentCount,
      row.createdAt
    ])
  )
  downloadFile(csv, 'admin-classes-selected.csv')
}

onMounted(() => {
  void loadCourseOptions()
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

.course-filter {
  width: 190px;
}

.modal-footer {
  justify-content: flex-end;
}
</style>
