<template>
  <SectionCard
    title="Agent 学习包"
    description="继续生成资源或查看学习包效果"
    :status="status"
    empty-title="暂无 Agent 任务"
    empty-description="可在 Agent 学习页生成个性化学习包。"
  >
    <template #emptyAction>
      <n-button type="primary" secondary @click="$emit('open', '/student/agent-learning')">打开 Agent 学习</n-button>
    </template>
    <div v-if="agentRun" class="summary-card">
      <n-tag :type="getAgentTagType(agentRun.status)" size="small">{{ getAgentStatusText(agentRun.status) }}</n-tag>
      <p>{{ agentRun.title }}</p>
      <div class="summary-card__footer">
        <span>{{ agentRun.updatedAt }}</span>
        <n-button text type="primary" @click="$emit('open', agentRun.actionUrl)">继续查看</n-button>
      </div>
    </div>
  </SectionCard>
</template>

<script setup lang="ts">
/**
 * Dashboard Agent 学习包入口卡。
 *
 * :Project: adaptive-edu
 * :File: AgentEntryCard.vue
 * :Author: Qintsg
 * :Date: 2026-06-13
 */
import { NButton, NTag } from 'naive-ui'

import SectionCard from '@/components/common/SectionCard.vue'
import type { DashboardAgentRunSummary } from './dashboardModels'

defineProps<{
  agentRun: DashboardAgentRunSummary | null
  status: 'ready' | 'loading' | 'empty' | 'error'
}>()

defineEmits<{
  open: [url: string]
}>()

/**
 * 获取 Agent 状态文本。
 *
 * :param status: 运行状态。
 * :returns: 展示文本。
 */
function getAgentStatusText(status: string): string {
  return {
    pending: '等待中',
    running: '运行中',
    completed: '已完成',
    failed: '失败',
    cancelled: '已取消'
  }[status] || '未知'
}

/**
 * 获取 Agent 状态标签类型。
 *
 * :param status: 运行状态。
 * :returns: Naive 标签类型。
 */
function getAgentTagType(status: string): 'default' | 'info' | 'success' | 'warning' | 'error' {
  if (status === 'completed') return 'success'
  if (status === 'running') return 'info'
  if (status === 'failed') return 'error'
  if (status === 'cancelled') return 'warning'
  return 'default'
}
</script>
