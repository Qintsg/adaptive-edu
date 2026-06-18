<template>
  <SectionCard
    title="最近反馈"
    description="来自最近一次作业或测评报告"
    :status="status"
    empty-title="暂无反馈报告"
    empty-description="提交作业或完成测评后可查看反馈摘要。"
  >
    <div v-if="feedback" class="summary-card">
      <n-tag :type="feedback.status === 'completed' ? 'success' : 'info'" size="small">
        {{ feedback.status === 'completed' ? '已生成' : '生成中' }}
      </n-tag>
      <p>{{ feedback.summary }}</p>
      <div class="summary-card__footer">
        <span>{{ feedback.generatedAt }}</span>
        <n-button text type="primary" @click="$emit('open', feedback.actionUrl)">查看报告</n-button>
      </div>
    </div>
  </SectionCard>
</template>

<script setup lang="ts">
/**
 * Dashboard 最近反馈摘要卡。
 *
 * :Project: adaptive-edu
 * :File: FeedbackSummaryCard.vue
 * :Author: Qintsg
 * :Date: 2026-06-13
 */
import { NButton, NTag } from 'naive-ui'

import SectionCard from '@/components/common/SectionCard.vue'
import type { DashboardFeedbackSummary } from './dashboardModels'

defineProps<{
  feedback: DashboardFeedbackSummary | null
  status: 'ready' | 'loading' | 'empty' | 'error'
}>()

defineEmits<{
  open: [url: string]
}>()
</script>
