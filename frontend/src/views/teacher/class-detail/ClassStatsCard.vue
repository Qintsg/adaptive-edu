<template>
  <n-card shadow="hover">
    <template #header>班级统计</template>
    <div class="stats-list">
      <div class="stat-item"><span>学生总数</span><strong>{{ stats.totalStudents }}</strong></div>
      <div class="stat-item"><span>班级掌握均值</span><strong>{{ stats.avgProgress }}%</strong></div>
      <div class="stat-item"><span>本周活跃</span><strong>{{ stats.weeklyActive }}</strong></div>
    </div>
  </n-card>
</template>

<script setup lang="ts">
/**
 * 班级详情统计卡片。
 *
 * :Project: adaptive-edu
 * :File: ClassStatsCard.vue
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import type { ClassStats } from './classDetailModels'

defineProps<{
  stats: ClassStats
}>()
</script>

<style scoped>
.stats-list {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.stat-item {
  display: flex;
  justify-content: space-between;
  padding: 12px 0;
  border-bottom: 1px solid var(--fl-color-stroke-1);
}

.stat-item:last-child {
  border-bottom: none;
}

.stat-item strong {
  color: var(--fl-color-brand-foreground);
  font-size: 18px;
}
</style>
