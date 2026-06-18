<template>
  <n-card class="profile-ability-card" shadow="hover">
    <template #header>
      <div class="card-header stacked">
        <div>
          <span class="card-eyebrow">Ability radar</span>
          <strong>{{ title }}</strong>
        </div>
        <n-tag v-if="data.length" type="success" :bordered="false">{{ data.length }} 项能力</n-tag>
      </div>
    </template>

    <div v-if="data.length" class="ability-chart-wrapper">
      <RadarChart :data="data" :max="100" :height="height" :show-value="true" />
    </div>
    <div v-if="data.length" class="ability-insights">
      <div class="insight-pill strong">
        <span>优势能力</span>
        <strong>{{ strongestAbility?.name || '-' }}</strong>
        <em>{{ strongestAbility?.value ?? 0 }}%</em>
      </div>
      <div class="insight-pill focus">
        <span>优先提升</span>
        <strong>{{ weakestAbility?.name || '-' }}</strong>
        <em>{{ weakestAbility?.value ?? 0 }}%</em>
      </div>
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
 * 学习画像能力雷达共用卡片。
 *
 * :Project: adaptive-edu
 * :File: ProfileAbilityCard.vue
 * :Author: Qintsg
 * :Date: 2026-06-17
 */
import { computed } from 'vue'

import AppIcon from '@/components/common/AppIcon.vue'
import RadarChart from '@/components/charts/RadarChart.vue'

export interface ProfileAbilityPoint {
  name: string
  value: number
}

const props = withDefaults(defineProps<{
  data: ProfileAbilityPoint[]
  title?: string
  emptyText?: string
  height?: string
}>(), {
  title: '能力画像',
  emptyText: '暂无能力数据。',
  height: '270px'
})

const strongestAbility = computed(() => [...props.data].sort((left, right) => right.value - left.value)[0] || null)
const weakestAbility = computed(() => [...props.data].sort((left, right) => left.value - right.value)[0] || null)
</script>

<style scoped>
.profile-ability-card {
  width: 100%;
  min-width: 0;
}

.profile-ability-card :deep(.n-card__body) {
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

.ability-chart-wrapper {
  display: flex;
  flex: 1 1 auto;
  align-items: center;
  justify-content: center;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
}

.ability-chart-wrapper > * {
  min-width: 0;
  max-width: 100%;
}

.profile-ability-card :deep(.radar-chart-wrapper) {
  box-sizing: border-box;
  width: 100%;
  max-width: 100%;
  min-width: 0;
  overflow: hidden;
}

.profile-ability-card :deep(.chart-container) {
  max-width: 100%;
  min-width: 0;
}

.ability-insights {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
  margin-top: 10px;
}

.insight-pill {
  min-width: 0;
  padding: 14px;
  border-radius: 18px;
  background: var(--bg-soft-alt);
}

.insight-pill.strong {
  background: rgba(16, 124, 16, 0.1);
}

.insight-pill.focus {
  background: rgba(241, 161, 10, 0.12);
}

.insight-pill span,
.insight-pill em {
  display: block;
  color: var(--text-secondary);
  font-size: 12px;
  font-style: normal;
}

.insight-pill strong {
  display: block;
  margin: 4px 0;
  color: var(--text-primary);
  font-size: 16px;
  overflow-wrap: anywhere;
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
  .ability-insights {
    grid-template-columns: 1fr;
  }
}
</style>
