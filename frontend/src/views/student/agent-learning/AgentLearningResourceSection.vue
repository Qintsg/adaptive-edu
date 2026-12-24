<script setup lang="ts">
/**
 * Agent 学习页生成资源区。
 *
 * :Project: adaptive-edu
 * :File: AgentLearningResourceSection.vue
 * :Author: Qintsg
 * :Date: 2026-06-14
 */
import GeneratedResourceCard from '@/components/agent/GeneratedResourceCard.vue'
import SectionCard from '@/components/common/SectionCard.vue'
import type { GeneratedLearningResource } from '@/api/student/agent'
import {
  NEmpty,
  NSkeleton
} from 'naive-ui'

defineProps<{
  loading: boolean
  resources: GeneratedLearningResource[]
}>()

defineEmits<{
  evidence: [resource: GeneratedLearningResource]
  feedback: [resource: GeneratedLearningResource]
}>()
</script>

<template>
  <SectionCard title="生成资源" description="每张卡片保留证据追溯、质量提示与学习反馈入口。">
    <n-empty v-if="!resources.length && !loading" description="暂无生成资源，先生成一个学习资源包。" />
    <n-skeleton v-if="loading" :rows="8" animated />
    <div v-else class="resource-grid">
      <GeneratedResourceCard
        v-for="resource in resources"
        :key="resource.resource_id"
        :resource="resource"
        @evidence="$emit('evidence', $event)"
        @feedback="$emit('feedback', $event)"
      />
    </div>
  </SectionCard>
</template>

<style scoped>
.resource-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

@media (max-width: 820px) {
  .resource-grid {
    grid-template-columns: 1fr;
  }
}
</style>
