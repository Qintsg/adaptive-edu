<template>
  <SectionCard
    title="今日待办"
    description="优先处理会影响路径和作业闭环的事项"
    :status="status"
    empty-title="暂无待办"
    empty-description="当前课程没有未完成测评或作业。"
  >
    <div class="todo-list">
      <button
        v-for="todo in todos"
        :key="`${todo.kind}-${todo.id ?? todo.title}`"
        class="todo-item"
        type="button"
        @click="$emit('open', todo)"
      >
        <span class="todo-item__content">
          <span class="todo-item__title-row">
            <strong>{{ todo.title }}</strong>
            <n-tag :type="getTodoTagType(todo.kind)" size="small">{{ getTodoKindText(todo.kind) }}</n-tag>
          </span>
          <span class="todo-item__description">{{ todo.description }}</span>
          <span v-if="todo.deadline" class="todo-item__deadline">截止 {{ formatDate(todo.deadline) }}</span>
        </span>
        <n-icon><ChevronRight24Regular /></n-icon>
      </button>
    </div>
  </SectionCard>
</template>

<script setup lang="ts">
/**
 * Dashboard 待办列表卡。
 *
 * :Project: adaptive-edu
 * :File: TodoListCard.vue
 * :Author: Qintsg
 * :Date: 2026-06-13
 */
import { ChevronRight24Regular } from '@vicons/fluent'
import { NIcon, NTag } from 'naive-ui'

import SectionCard from '@/components/common/SectionCard.vue'
import { formatDate } from '../studentViewUtils'
import type { DashboardTodoItem } from './dashboardModels'
import { getTodoTagType } from './dashboardModels'

defineProps<{
  todos: DashboardTodoItem[]
  status: 'ready' | 'loading' | 'empty' | 'error'
}>()

defineEmits<{
  open: [todo: DashboardTodoItem]
}>()

/**
 * 获取待办类型文本。
 *
 * :param kind: 待办类型。
 * :returns: 展示文本。
 */
function getTodoKindText(kind: string): string {
  return {
    ability: '能力',
    habit: '偏好',
    knowledge: '测评',
    exam: '作业'
  }[kind] || '任务'
}
</script>
