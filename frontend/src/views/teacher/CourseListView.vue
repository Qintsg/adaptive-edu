<template>
  <div class="course-list-view">
    <PageHero eyebrow="教师工作台" title="课程管理" description="统一管理课程基本信息，并从课程详情进入题库、资源、图谱与作业工作台。">
      <template #actions>
        <n-button type="primary" @click="createCourse">
          <template #icon>
            <AppIcon name="Plus" />
          </template>
          创建课程
        </n-button>
        <n-button secondary @click="openImportCoursePage">
          <template #icon>
            <AppIcon name="Upload" />
          </template>
          导入建课
        </n-button>
      </template>
    </PageHero>

    <n-card shadow="hover">
      <div class="filter-bar">
        <n-input
          v-model:value="table.filters.keyword"
          placeholder="搜索课程名称"
          clearable
          class="keyword-filter"
          @keyup.enter="handleFilterChange"
        />
        <n-button type="primary" @click="handleFilterChange">搜索</n-button>
        <n-button @click="resetFilter">重置</n-button>
      </div>

      <n-data-table
        remote
        :columns="columns"
        :data="table.rows.value"
        :loading="table.loading.value"
        :pagination="table.pagination.value"
        :row-key="rowKey"
        :scroll-x="820"
      />
    </n-card>
  </div>
</template>

<script setup lang="ts">
/**
 * 教师端课程列表视图。
 *
 * :Project: adaptive-edu
 * :File: CourseListView.vue
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import { h, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { NButton, NSpace, NTag, type DataTableColumns } from 'naive-ui'

import AppIcon from '@/components/common/AppIcon.vue'
import PageHero from '@/components/common/PageHero.vue'
import { useServerTable } from '@/composables/useServerTable'
import { appDialog, appMessage } from '@/utils/feedback'
import {
  deleteCourse as apiDeleteCourse,
  getMyCourses,
  type TeacherCourseListParams,
  type TeacherCoursePayload
} from '@/api/teacher/course'
import {
  extractList,
  extractTotal,
  formatDateTime,
  normalizeBoolean,
  normalizeIdentifier,
  normalizeText,
  type Identifier
} from './teacherViewUtils'

interface CourseFilter extends Record<string, unknown> {
  keyword: string
}

interface CourseRow {
  id: Identifier
  name: string
  description: string
  isPublic: boolean
  createdAt: string
}

const router = useRouter()

/**
 * 收敛课程摘要。
 *
 * :param value: 后端课程 payload。
 * :param index: 回退序号。
 * :returns: 表格行。
 */
function normalizeCourseSummary(value: TeacherCoursePayload, index: number): CourseRow {
  return {
    id: normalizeIdentifier(value.course_id ?? value.id, index) ?? index,
    name: normalizeText(value.course_name ?? value.name) || '未命名课程',
    description: normalizeText(value.course_description ?? value.description) || '-',
    isPublic: normalizeBoolean(value.is_public),
    createdAt: formatDateTime(value.created_at)
  }
}

/**
 * 构建课程查询参数。
 *
 * :param query: 分页查询。
 * :param filters: 筛选条件。
 * :returns: 后端查询参数。
 */
function buildCourseParams(query: { page: number; pageSize: number }, filters: CourseFilter): TeacherCourseListParams {
  const params: TeacherCourseListParams = {
    page: query.page,
    page_size: query.pageSize,
    size: query.pageSize
  }
  const keyword = normalizeText(filters.keyword)
  if (keyword) params.keyword = keyword
  return params
}

const table = useServerTable<CourseRow, CourseFilter>({
  filters: { keyword: '' },
  async load(query, filters) {
    const response = await getMyCourses(buildCourseParams(query, filters))
    const rows = extractList(response, ['courses', 'results'])
      .map((course, index) => normalizeCourseSummary(course as TeacherCoursePayload, index))
    return { rows, total: extractTotal(response, rows.length) }
  }
})

const columns: DataTableColumns<CourseRow> = [
  { title: '课程名称', key: 'name', minWidth: 180 },
  { title: '课程描述', key: 'description', minWidth: 260, ellipsis: { tooltip: true } },
  {
    title: '状态',
    key: 'isPublic',
    width: 110,
    render(row) {
      return h(NTag, { type: row.isPublic ? 'success' : 'info', bordered: false }, {
        default: () => (row.isPublic ? '公开' : '未公开')
      })
    }
  },
  { title: '创建时间', key: 'createdAt', width: 180 },
  {
    title: '操作',
    key: 'actions',
    width: 230,
    render(row) {
      return h(NSpace, { size: 6, wrap: false }, {
        default: () => [
          h(NButton, { size: 'small', text: true, type: 'primary', onClick: () => viewCourse(row) }, { default: () => '查看详情' }),
          h(NButton, { size: 'small', text: true, type: 'warning', onClick: () => editCourse(row) }, { default: () => '编辑' }),
          h(NButton, { size: 'small', text: true, type: 'error', onClick: () => { void deleteCourse(row) } }, { default: () => '删除' })
        ]
      })
    }
  }
]

/**
 * 表格行 key。
 *
 * :param row: 课程行。
 * :returns: 行标识。
 */
function rowKey(row: CourseRow): Identifier {
  return row.id
}

/**
 * 执行筛选。
 *
 * :returns: 无返回值。
 */
function handleFilterChange(): void {
  void table.resetAndRefresh()
}

/**
 * 重置筛选。
 *
 * :returns: 无返回值。
 */
function resetFilter(): void {
  table.filters.keyword = ''
  handleFilterChange()
}

/**
 * 跳转创建课程页。
 *
 * :returns: 无返回值。
 */
function createCourse(): void {
  void router.push('/teacher/courses/create')
}

/**
 * 新窗口打开导入建课页。
 *
 * :returns: 无返回值。
 */
function openImportCoursePage(): void {
  const targetRoute = router.resolve({ path: '/teacher/courses/create' })
  window.open(targetRoute.href, '_blank', 'noopener')
}

/**
 * 查看课程详情。
 *
 * :param course: 课程行。
 * :returns: 无返回值。
 */
function viewCourse(course: CourseRow): void {
  void router.push(`/teacher/courses/${course.id}`)
}

/**
 * 编辑课程。
 *
 * :param course: 课程行。
 * :returns: 无返回值。
 */
function editCourse(course: CourseRow): void {
  void router.push(`/teacher/courses/${course.id}/edit`)
}

/**
 * 删除课程。
 *
 * :param course: 课程行。
 * :returns: 无返回值。
 */
async function deleteCourse(course: CourseRow): Promise<void> {
  try {
    await appDialog.confirm('确定删除该课程吗？此操作不可恢复。', '删除确认', { type: 'warning' })
    await apiDeleteCourse(course.id)
    appMessage.success('删除成功')
    await table.refresh()
  } catch (error) {
    if (error !== 'cancel') {
      console.error('删除课程失败:', error)
      appMessage.error('删除课程失败')
    }
  }
}

onMounted(() => {
  void table.refresh()
})
</script>

<style scoped>
.course-list-view {
  display: grid;
  gap: 20px;
}

.filter-bar {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 20px;
}

.keyword-filter {
  width: min(260px, 100%);
}
</style>
