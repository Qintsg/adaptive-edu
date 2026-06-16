<template>
  <section class="course-workspace-tabs">
    <div class="course-workspace-tabs__header">
      <div class="course-workspace-tabs__copy">
        <p class="course-workspace-tabs__eyebrow">课程工作区</p>
        <h2 class="course-workspace-tabs__title">{{ courseTitle }}</h2>
        <p class="course-workspace-tabs__description">
          题库、资源、知识图谱和作业在这里统一维护，课程上下文不会在页面间丢失。
        </p>
      </div>
      <n-space v-if="courseBadges.length" size="8" wrap class="course-workspace-tabs__badges">
        <n-tag v-for="badge in courseBadges" :key="badge.text" :bordered="false" size="small" :type="badge.type">
          {{ badge.text }}
        </n-tag>
      </n-space>
    </div>

    <n-tabs
      :value="activeTab"
      type="line"
      size="large"
      :animated="false"
      class="course-workspace-tabs__tabs"
      @update:value="handleTabChange"
    >
      <n-tab-pane
        v-for="tab in workspaceTabs"
        :key="tab.key"
        :name="tab.key"
        :tab="tab.label"
      />
    </n-tabs>
  </section>
</template>

<script setup lang="ts">
/**
 * 教师端课程工作区统一导航。
 *
 * :Project: adaptive-edu
 * :File: CourseWorkspaceTabs.vue
 * :Author: Qintsg
 * :Date: 2026-06-15
 */
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { useCourseStore } from '@/stores/course'
import { normalizeIdentifier, normalizeText } from '../teacherViewUtils'
import {
  buildTeacherCourseWorkspacePath,
  resolveTeacherCourseWorkspaceKey,
  TEACHER_COURSE_WORKSPACE_TABS,
  type TeacherCourseWorkspaceKey
} from './teacherCourseWorkspaceModels'

interface CourseBadge {
  text: string
  type: 'default' | 'info' | 'success' | 'warning' | 'error'
}

const route = useRoute()
const router = useRouter()
const courseStore = useCourseStore()

const props = withDefaults(defineProps<{
  courseTitle?: string
  className?: string
}>(), {
  courseTitle: '',
  className: ''
})

const workspaceTabs = computed(() => TEACHER_COURSE_WORKSPACE_TABS)

const activeTab = computed<TeacherCourseWorkspaceKey>(() => resolveTeacherCourseWorkspaceKey(route.name))

const courseTitle = computed(() => normalizeText(props.courseTitle) || normalizeText(courseStore.courseName) || '课程工作台')
const courseBadges = computed<CourseBadge[]>(() => {
  const badges: CourseBadge[] = []
  const className = normalizeText(props.className) || normalizeText(courseStore.className)
  if (className) {
    badges.push({ text: `班级：${className}`, type: 'info' })
  }
  if (courseStore.courseId !== null && courseStore.courseId !== undefined) {
    badges.push({ text: `课程ID：${String(courseStore.courseId)}`, type: 'default' })
  }
  return badges
})

const activeCourseId = computed(() => normalizeIdentifier(route.params.courseId) ?? courseStore.courseId ?? null)

/**
 * 切换工作区。
 *
 * :param nextTab: 目标工作区。
 * :returns: 无返回值。
 */
function handleTabChange(nextTab: string | number): void {
  const workspaceKey = String(nextTab) as TeacherCourseWorkspaceKey
  if (workspaceKey === activeTab.value) return
  void router.push(buildTeacherCourseWorkspacePath(workspaceKey, activeCourseId.value))
}
</script>

<style scoped>
.course-workspace-tabs {
  display: grid;
  gap: 14px;
  padding: 16px 0 4px;
}

.course-workspace-tabs__header {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  align-items: flex-start;
}

.course-workspace-tabs__copy {
  display: grid;
  gap: 4px;
}

.course-workspace-tabs__eyebrow {
  margin: 0;
  font-size: 12px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--fl-color-neutral-foreground-3);
}

.course-workspace-tabs__title {
  margin: 0;
  font-size: 20px;
  font-weight: 700;
  color: var(--fl-color-neutral-foreground-1);
}

.course-workspace-tabs__description {
  margin: 0;
  font-size: 13px;
  color: var(--fl-color-neutral-foreground-3);
}

.course-workspace-tabs__badges {
  justify-content: flex-end;
}

.course-workspace-tabs__tabs :deep(.n-tabs-pane-wrapper) {
  display: none;
}

@media (max-width: 720px) {
  .course-workspace-tabs__header {
    flex-direction: column;
  }
}
</style>
