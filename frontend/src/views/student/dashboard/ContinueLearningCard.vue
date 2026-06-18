<template>
  <SectionCard
    title="继续学习"
    description="按当前路径给出的下一步行动"
    :status="status"
    empty-title="暂无学习路径"
    empty-description="完成初始测评后会生成个性化路径。"
  >
    <template #emptyAction>
      <n-button type="primary" secondary @click="$emit('open', '/student/assessment')">前往测评</n-button>
    </template>
    <div v-if="node" class="continue-card">
      <div class="continue-card__main">
        <n-tag :type="getNodeTagType(node.status)" size="small">
          {{ getNodeStatusText(node.status) }}
        </n-tag>
        <h2>{{ node.title }}</h2>
        <p>{{ node.reason }}</p>
        <div class="continue-card__meta">
          <span v-if="node.knowledgePointName">{{ node.knowledgePointName }}</span>
          <span>{{ node.nodeType === 'test' ? '阶段测试' : '学习节点' }}</span>
          <span v-if="node.estimatedMinutes">{{ node.estimatedMinutes }} 分钟</span>
        </div>
      </div>
      <n-button type="primary" size="large" @click="$emit('continue')">
        <template #icon>
          <n-icon><PlayCircle24Regular /></n-icon>
        </template>
        继续
      </n-button>
    </div>
  </SectionCard>
</template>

<script setup lang="ts">
/**
 * Dashboard 继续学习主卡。
 *
 * :Project: adaptive-edu
 * :File: ContinueLearningCard.vue
 * :Author: Qintsg
 * :Date: 2026-06-13
 */
import { PlayCircle24Regular } from '@vicons/fluent'
import { NButton, NIcon, NTag } from 'naive-ui'

import SectionCard from '@/components/common/SectionCard.vue'
import type { DashboardContinueNode } from './dashboardModels'
import { getNodeStatusText, getNodeTagType } from './dashboardModels'

defineProps<{
  node: DashboardContinueNode | null
  status: 'ready' | 'loading' | 'empty' | 'error'
}>()

defineEmits<{
  continue: []
  open: [url: string]
}>()
</script>
