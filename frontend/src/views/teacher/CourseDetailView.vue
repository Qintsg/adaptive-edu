<template>
  <div class="course-detail-view">
    <PageHero
      eyebrow="教师工作台"
      :title="currentCourse?.name || '课程概览'"
      :description="currentCourse?.description || '围绕课程查看概览、进入四区工作台，并快速回到班级与作业维护。'"
    >
      <template #actions>
        <n-button secondary @click="goBack">
          <template #icon>
            <AppIcon name="ArrowLeft" />
          </template>
          返回课程列表
        </n-button>
        <n-button type="primary" @click="editCourse">
          <template #icon>
            <AppIcon name="Edit" />
          </template>
          编辑课程
        </n-button>
      </template>
    </PageHero>

    <CourseWorkspaceTabs :course-title="currentCourse?.name" />

    <n-spin :show="loading">
      <SectionCard
        title="课程总览"
        description="课程信息、工作区入口与最近班级。"
        :status="courseSectionStatus"
        empty-title="当前课程暂无内容"
        empty-description="先完善课程简介，再进入题库、资源和知识图谱工作区。"
        error-title="课程概览加载失败"
        error-description="课程信息暂时无法获取，请稍后重试。"
        @retry="loadContext"
      >
        <template #emptyAction>
          <n-button type="primary" secondary @click="goBack">返回课程列表</n-button>
        </template>

        <div v-if="currentCourse" class="overview-panel">
          <div class="overview-panel__meta">
            <div class="overview-panel__title-row">
              <div>
                <p class="overview-panel__eyebrow">当前课程</p>
                <h2 class="overview-panel__title">{{ currentCourse.name }}</h2>
              </div>
              <n-space size="8" wrap>
                <n-tag :bordered="false" type="info">{{ currentCourse.isPublic ? '已发布' : '草稿' }}</n-tag>
                <n-tag :bordered="false" type="default">课程 ID {{ currentCourse.id }}</n-tag>
              </n-space>
            </div>
            <p class="overview-panel__description">
              {{ currentCourse.description || '课程暂无简介。你可以先进入题库、资源或知识图谱工作区补齐内容。' }}
            </p>
          </div>

          <CourseStatsGrid :stats="courseStats" />

          <div class="overview-panel__actions">
            <button
              v-for="action in quickActions"
              :key="action.actionUrl"
              class="overview-action"
              type="button"
              @click="goTo(action.actionUrl)"
            >
              <span class="overview-action__icon">
                <AppIcon :name="action.icon" :size="20" />
              </span>
              <span class="overview-action__body">
                <span class="overview-action__count">{{ action.count }}</span>
                <span class="overview-action__label">{{ action.countLabel }} · {{ action.title }}</span>
                <span class="overview-action__description">{{ action.description }}</span>
              </span>
            </button>
          </div>

          <div v-if="recentClasses.length" class="overview-panel__classes">
            <div class="overview-panel__section-title">最近班级</div>
            <button
              v-for="classItem in recentClasses"
              :key="classItem.id"
              class="class-chip"
              type="button"
              @click="goToClass(classItem.id)"
            >
              <span class="class-chip__name">{{ classItem.name }}</span>
              <span class="class-chip__count">{{ classItem.studentCount }} 名学生</span>
            </button>
          </div>
        </div>
      </SectionCard>

      <n-grid :cols="24" :x-gap="16" :y-gap="16" responsive="screen" class="content-row">
        <n-grid-item :span="24" :lg="14">
          <SectionCard
            title="课程待办"
            description="课程层面的重点工作与下一步动作。"
            :status="taskSectionStatus"
            empty-title="暂无课程待办"
            empty-description="当前课程没有待处理工作。"
          >
            <div v-if="recentTasks.length" class="task-list">
              <article v-for="task in recentTasks" :key="task.kind + task.title" class="task-item">
                <div class="task-item__copy">
                  <div class="task-item__title-row">
                    <h3 class="task-item__title">{{ task.title }}</h3>
                    <n-tag size="small" :bordered="false" type="warning">优先级 {{ task.priority }}</n-tag>
                  </div>
                  <p class="task-item__description">{{ task.description }}</p>
                </div>
                <n-button size="small" secondary @click="goTo(task.actionUrl)">打开</n-button>
              </article>
            </div>
          </SectionCard>
        </n-grid-item>

        <n-grid-item :span="24" :lg="10">
          <SectionCard
            title="风险学生"
            description="按掌握度从低到高排列的学生名单。"
            :status="riskSectionStatus"
            empty-title="暂无风险学生"
            empty-description="当前课程没有需要重点跟进的学生。"
          >
            <n-data-table
              v-if="riskStudents.length"
              :columns="riskColumns"
              :data="riskStudents"
              :pagination="false"
              :row-key="riskRowKey"
              :scroll-x="520"
              size="small"
            />
          </SectionCard>
        </n-grid-item>
      </n-grid>
    </n-spin>
  </div>
</template>

<script setup lang="ts">
/**
 * 教师端课程概览视图。
 *
 * :Project: adaptive-edu
 * :File: CourseDetailView.vue
 * :Author: Qintsg
 * :Date: 2026-06-15
 */
import { computed, h } from 'vue'
import { useRouter } from 'vue-router'
import { NButton, NTag, type DataTableColumns } from 'naive-ui'

import AppIcon from '@/components/common/AppIcon.vue'
import PageHero from '@/components/common/PageHero.vue'
import SectionCard, { type SectionCardStatus } from '@/components/common/SectionCard.vue'
import { normalizeIdentifier, type Identifier } from './teacherViewUtils'
import CourseStatsGrid from './course-detail/CourseStatsGrid.vue'
import CourseWorkspaceTabs from './course-detail/CourseWorkspaceTabs.vue'
import { useTeacherCourseContext, type TeacherCourseRiskItem } from './useTeacherCourseContext'

const router = useRouter()
const {
  courseStats,
  currentCourse,
  hasCourse,
  loadContext,
  loadError,
  loading,
  quickActions,
  recentClasses,
  recentTasks,
  riskStudents
} = useTeacherCourseContext()

const courseSectionStatus = computed<SectionCardStatus>(() => {
  if (loading.value) return 'loading'
  if (loadError.value) return 'error'
  if (!hasCourse.value || !currentCourse.value) return 'empty'
  return 'ready'
})

const taskSectionStatus = computed<SectionCardStatus>(() => {
  if (loading.value) return 'loading'
  return recentTasks.value.length ? 'ready' : 'empty'
})

const riskSectionStatus = computed<SectionCardStatus>(() => {
  if (loading.value) return 'loading'
  return riskStudents.value.length ? 'ready' : 'empty'
})

const riskColumns: DataTableColumns<TeacherCourseRiskItem> = [
  { title: '班级', key: 'className', width: 110, ellipsis: { tooltip: true } },
  { title: '学生', key: 'studentName', minWidth: 110, ellipsis: { tooltip: true } },
  {
    title: '掌握度',
    key: 'masteryPercent',
    width: 100,
    render(row) {
      return h(NTag, { bordered: false, type: masteryTagType(row.masteryPercent) }, {
        default: () => `${row.masteryPercent}%`
      })
    }
  },
  {
    title: '操作',
    key: 'actionUrl',
    width: 110,
    render(row) {
      return h(NButton, { size: 'small', text: true, type: 'primary', onClick: () => goTo(row.actionUrl) }, {
        default: () => '查看画像'
      })
    }
  }
]

/**
 * 返回课程列表。
 *
 * :returns: 无返回值。
 */
function goBack(): void {
  void router.push('/teacher/courses')
}

/**
 * 进入编辑课程页。
 *
 * :returns: 无返回值。
 */
function editCourse(): void {
  const courseId = normalizeIdentifier(currentCourse.value?.id)
  if (courseId === null) return
  void router.push(`/teacher/courses/${courseId}/edit`)
}

/**
 * 跳转到目标地址。
 *
 * :param url: 目标地址。
 * :returns: 无返回值。
 */
function goTo(url: string): void {
  void router.push(url)
}

/**
 * 跳转班级详情。
 *
 * :param classId: 班级标识。
 * :returns: 无返回值。
 */
function goToClass(classId: Identifier): void {
  const normalizedClassId = normalizeIdentifier(classId)
  if (normalizedClassId === null) return
  void router.push(`/teacher/classes/${normalizedClassId}`)
}

/**
 * 生成风险标签类型。
 *
 * :param percent: 掌握度百分比。
 * :returns: 标签类型。
 */
function masteryTagType(percent: number): 'error' | 'warning' | 'success' {
  if (percent < 40) return 'error'
  if (percent < 70) return 'warning'
  return 'success'
}

/**
 * 生成风险学生行 key。
 *
 * :param row: 风险学生行。
 * :returns: 行唯一键。
 */
function riskRowKey(row: TeacherCourseRiskItem): string {
  return `${row.classId}-${row.studentId}`
}
</script>

<style scoped>
.course-detail-view {
  display: grid;
  gap: 20px;
}

.overview-panel {
  display: grid;
  gap: 16px;
}

.overview-panel__meta {
  display: grid;
  gap: 10px;
}

.overview-panel__title-row {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  align-items: flex-start;
}

.overview-panel__eyebrow {
  margin: 0 0 4px;
  font-size: 12px;
  letter-spacing: 0.08em;
  color: var(--fl-color-neutral-foreground-3);
  text-transform: uppercase;
}

.overview-panel__title {
  margin: 0;
  font-size: 22px;
  font-weight: 700;
  color: var(--fl-color-neutral-foreground-1);
}

.overview-panel__description {
  margin: 0;
  font-size: 14px;
  color: var(--fl-color-neutral-foreground-3);
  line-height: 1.7;
}

.overview-panel__actions {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

.overview-action {
  display: grid;
  grid-template-columns: 40px minmax(0, 1fr);
  gap: 12px;
  align-items: start;
  padding: 14px;
  border: 1px solid var(--fl-color-stroke-1);
  border-radius: 10px;
  background: var(--fl-color-neutral-background-2);
  text-align: left;
  cursor: pointer;
  transition: transform 0.18s ease, border-color 0.18s ease, background 0.18s ease;
}

.overview-action:hover {
  transform: translateY(-2px);
  border-color: var(--fl-color-brand-background);
  background: var(--fl-color-brand-subtle-background);
}

.overview-action__icon {
  width: 40px;
  height: 40px;
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--fl-color-brand-foreground);
  background: var(--fl-color-neutral-background-1);
}

.overview-action__body {
  display: grid;
  gap: 2px;
}

.overview-action__count {
  font-size: 18px;
  font-weight: 700;
  color: var(--fl-color-neutral-foreground-1);
}

.overview-action__label {
  font-size: 13px;
  font-weight: 600;
  color: var(--fl-color-neutral-foreground-2);
}

.overview-action__description {
  font-size: 12px;
  color: var(--fl-color-neutral-foreground-3);
  line-height: 1.5;
}

.overview-panel__classes {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: center;
}

.overview-panel__section-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--fl-color-neutral-foreground-2);
  margin-right: 4px;
}

.class-chip {
  display: grid;
  gap: 2px;
  min-width: 160px;
  padding: 12px 14px;
  border-radius: 10px;
  border: 1px solid var(--fl-color-stroke-1);
  background: var(--fl-color-neutral-background-1);
  text-align: left;
  cursor: pointer;
}

.class-chip__name {
  font-size: 13px;
  font-weight: 600;
  color: var(--fl-color-neutral-foreground-1);
}

.class-chip__count {
  font-size: 12px;
  color: var(--fl-color-neutral-foreground-3);
}

.content-row {
  margin-top: 4px;
}

.task-list {
  display: grid;
  gap: 12px;
}

.task-item {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  align-items: center;
  padding: 14px 16px;
  border: 1px solid var(--fl-color-stroke-1);
  border-radius: 10px;
  background: var(--fl-color-neutral-background-1);
}

.task-item__copy {
  display: grid;
  gap: 6px;
}

.task-item__title-row {
  display: flex;
  gap: 10px;
  align-items: center;
  flex-wrap: wrap;
}

.task-item__title {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  color: var(--fl-color-neutral-foreground-1);
}

.task-item__description {
  margin: 0;
  font-size: 13px;
  color: var(--fl-color-neutral-foreground-3);
  line-height: 1.6;
}

@media (max-width: 960px) {
  .overview-panel__actions {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 720px) {
  .overview-panel__title-row,
  .task-item {
    align-items: flex-start;
    flex-direction: column;
  }

  .overview-panel__actions {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
