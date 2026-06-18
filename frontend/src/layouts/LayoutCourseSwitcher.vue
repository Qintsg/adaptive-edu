<template>
  <!-- Only render the trigger when course context exists, avoiding an empty header affordance. -->
  <n-dropdown
    v-if="visible && currentCourse"
    trigger="click"
    :options="courseOptions"
    @select="handleSelect"
  >
    <button
      class="course-selector"
      type="button"
      :aria-label="`切换课程，当前课程：${currentCourse.course_name}`"
      :title="`切换课程，当前课程：${currentCourse.course_name}`"
    >
      <AppIcon name="Reading" />
      <span class="course-name">{{ currentCourse.course_name }}</span>
      <AppIcon name="ChevronDown" class="dropdown-arrow" />
    </button>
  </n-dropdown>
</template>

<script setup lang="ts">
/**
 * 顶栏课程切换器。
 *
 * :Project: adaptive-edu
 * :File: LayoutCourseSwitcher.vue
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import { computed } from 'vue'
import { NDropdown, type DropdownOption } from 'naive-ui'

import AppIcon from '@/components/common/AppIcon.vue'
import { renderIcon } from '@/theme/icons'

export interface LayoutCourseSummary {
  course_id: number | string
  course_name: string
  class_id?: number | string | null
  class_name?: string | null
}

const props = withDefaults(defineProps<{
  visible?: boolean
  currentCourse?: LayoutCourseSummary | null
  courses?: LayoutCourseSummary[]
  userRole?: string
}>(), {
  visible: false,
  currentCourse: null,
  courses: () => [],
  userRole: ''
})

const emit = defineEmits<{
  change: [command: LayoutCourseSummary | 'switch']
}>()

const courseCommandMap = computed(() => {
  const commandMap = new Map<string, LayoutCourseSummary>()
  props.courses.forEach(course => {
    commandMap.set(`course:${course.course_id}`, course)
  })
  return commandMap
})

const courseOptions = computed<DropdownOption[]>(() => {
  const options: DropdownOption[] = props.courses.map(course => ({
    label: course.course_name,
    key: `course:${course.course_id}`,
    icon: renderIcon(course.course_id === props.currentCourse?.course_id ? 'CheckCircle' : 'Reading')
  }))

  if (props.userRole === 'student') {
    options.push(
      { type: 'divider', key: 'divider' },
      { label: '切换课程', key: 'switch', icon: renderIcon('ArrowSync') }
    )
  }

  return options
})

/**
 * 处理课程菜单选择。
 *
 * :param key: 菜单选项 key。
 * :returns: 无返回值。
 */
function handleSelect(key: string | number): void {
  if (key === 'switch') {
    emit('change', 'switch')
    return
  }
  const course = courseCommandMap.value.get(String(key))
  if (course) {
    emit('change', course)
  }
}
</script>

<style scoped>
/* Pill styling helps the current course read like navigational context rather than a plain button. */
.course-selector {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  border-radius: 999px;
  cursor: pointer;
  color: var(--text-regular);
  background: rgba(15, 108, 189, 0.08);
  border: 1px solid rgba(15, 108, 189, 0.12);
  font: inherit;
  transition: all 0.3s;
}

.course-selector:hover {
  background: rgba(15, 108, 189, 0.12);
  color: var(--primary-color);
}

.course-name {
  max-width: 150px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dropdown-arrow {
  color: var(--text-secondary);
}
</style>
