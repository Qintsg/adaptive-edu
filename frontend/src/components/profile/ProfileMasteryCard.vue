<template>
  <n-card class="profile-mastery-card" shadow="hover">
    <template #header>
      <div class="card-header stacked">
        <div>
          <span class="card-eyebrow">Knowledge map</span>
          <strong>{{ title }}</strong>
        </div>
        <span class="mastery-meta">{{ data.length }} 个知识点</span>
      </div>
    </template>

    <div v-if="data.length" class="mastery-panel">
      <div class="mastery-pulse">
        <div>
          <span>整体掌握均值</span>
          <strong>{{ average }}%</strong>
        </div>
        <n-progress :percentage="average" :stroke-width="12" :show-text="false" />
      </div>

      <div class="mastery-summary">
        <div class="mastery-stat">
          <strong>{{ highCount }}</strong>
          <span>高掌握</span>
        </div>
        <div class="mastery-stat">
          <strong>{{ mediumCount }}</strong>
          <span>待巩固</span>
        </div>
        <div class="mastery-stat warning">
          <strong>{{ lowCount }}</strong>
          <span>薄弱项</span>
        </div>
      </div>

      <div v-if="weakItems.length" class="focus-cluster">
        <span>优先突破</span>
        <n-tag v-for="item in weakItems" :key="item.pointId || item.name" type="warning" :bordered="false">
          {{ item.name }} · {{ item.value }}%
        </n-tag>
      </div>

      <slot name="weak-actions" :items="weakItems" />
      <slot />
    </div>

    <div v-else class="chart-placeholder">
      <AppIcon name="DataAnalysis" :size="48" />
      <p>{{ emptyText }}</p>
      <slot name="empty-action" />
    </div>
  </n-card>
</template>

<script setup lang="ts">
/**
 * 学习画像知识掌握度共用卡片。
 *
 * :Project: adaptive-edu
 * :File: ProfileMasteryCard.vue
 * :Author: Qintsg
 * :Date: 2026-06-17
 */
import { computed } from 'vue'

import AppIcon from '@/components/common/AppIcon.vue'

export interface ProfileMasteryPoint {
  pointId: string
  name: string
  value: number
}

const props = withDefaults(defineProps<{
  data: ProfileMasteryPoint[]
  title?: string
  emptyText?: string
}>(), {
  title: '知识掌握度',
  emptyText: '暂无知识掌握度数据。'
})

const average = computed(() => {
  if (!props.data.length) return 0
  return Math.round(props.data.reduce((sum, item) => sum + item.value, 0) / props.data.length)
})
const highCount = computed(() => props.data.filter((item) => item.value >= 80).length)
const mediumCount = computed(() => props.data.filter((item) => item.value >= 60 && item.value < 80).length)
const lowCount = computed(() => props.data.filter((item) => item.value < 60).length)
const weakItems = computed(() => [...props.data].sort((left, right) => left.value - right.value).slice(0, 3))
</script>

<style scoped>
.profile-mastery-card {
  width: 100%;
  min-width: 0;
}

.profile-mastery-card :deep(.n-card__body) {
  display: flex;
  flex-direction: column;
  min-height: 0;
  padding: 18px;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
}

.card-header.stacked strong {
  display: block;
  color: var(--text-primary);
  font-size: 17px;
}

.card-eyebrow {
  display: block;
  margin-bottom: 2px;
  color: var(--text-secondary);
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.14em;
  text-transform: uppercase;
}

.mastery-meta {
  font-size: 13px;
  color: var(--text-secondary);
}

.mastery-panel {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
  min-height: 0;
}

.mastery-pulse {
  display: grid;
  grid-template-columns: 136px minmax(0, 1fr);
  align-items: center;
  gap: 14px;
  padding: 14px;
  border-radius: 14px;
  background: var(--bg-soft);
  min-width: 0;
}

.mastery-pulse span {
  color: var(--text-secondary);
  font-size: 12px;
}

.mastery-pulse strong {
  display: block;
  color: var(--text-primary);
  font-size: 26px;
  line-height: 1.1;
}

.mastery-summary {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  min-width: 0;
}

.mastery-stat {
  min-width: 0;
  padding: 12px 10px;
  border-radius: 12px;
  background: var(--bg-soft);
  text-align: center;
}

.mastery-stat.warning {
  background: rgba(184, 141, 71, 0.14);
}

.mastery-stat strong {
  display: block;
  font-size: 22px;
  color: var(--text-primary);
}

.mastery-stat span {
  font-size: 13px;
  color: var(--text-secondary);
}

.focus-cluster {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  padding: 10px 12px;
  border-radius: 12px;
  background: rgba(255, 244, 206, 0.42);
  min-width: 0;
}

.focus-cluster > span {
  color: var(--warning-color);
  font-size: 13px;
  font-weight: 700;
}

.chart-placeholder {
  min-height: 170px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: var(--text-secondary);
  text-align: center;
}

.chart-placeholder p {
  margin: 12px 0;
}

@media (max-width: 768px) {
  .mastery-pulse,
  .mastery-summary {
    grid-template-columns: 1fr;
  }
}
</style>
