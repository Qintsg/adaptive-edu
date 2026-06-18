<template>
  <SectionCard title="快捷入口" description="常用学习操作">
    <div class="quick-actions">
      <button
        v-for="action in actions"
        :key="action.url"
        class="quick-item"
        type="button"
        @click="$emit('open', action.url)"
      >
        <n-icon :component="action.icon" />
        <span>{{ action.label }}</span>
      </button>
    </div>
  </SectionCard>
</template>

<script setup lang="ts">
/**
 * Dashboard 快捷入口卡。
 *
 * :Project: adaptive-edu
 * :File: QuickActionsCard.vue
 * :Author: Qintsg
 * :Date: 2026-06-13
 */
import type { Component } from 'vue'
import {
  Chat24Regular,
  Document24Regular,
  FolderOpen24Regular,
  Person24Regular,
  Share24Regular
} from '@vicons/fluent'
import { NIcon } from 'naive-ui'

import SectionCard from '@/components/common/SectionCard.vue'

interface QuickAction {
  label: string
  url: string
  icon: Component
}

const actions: QuickAction[] = [
  { label: '知识图谱', url: '/student/knowledge-map', icon: Share24Regular },
  { label: '在线作业', url: '/student/exams', icon: Document24Regular },
  { label: '学习画像', url: '/student/profile', icon: Person24Regular },
  { label: '课程资源', url: '/student/resources', icon: FolderOpen24Regular },
  { label: 'AI 助手', url: '/student/ai-assistant', icon: Chat24Regular }
]

defineEmits<{
  open: [url: string]
}>()
</script>
