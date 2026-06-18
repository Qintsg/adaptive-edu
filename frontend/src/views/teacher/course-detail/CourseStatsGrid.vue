<template>
  <n-grid :cols="4" :x-gap="16" :y-gap="16" responsive="screen" class="stat-row">
    <n-grid-item v-for="item in items" :key="item.title">
      <n-card shadow="hover" class="stat-card">
        <n-statistic :title="item.title" :value="item.value" />
      </n-card>
    </n-grid-item>
  </n-grid>
</template>

<script setup lang="ts">
/**
 * 课程详情统计网格。
 *
 * :Project: adaptive-edu
 * :File: CourseStatsGrid.vue
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import { computed } from 'vue'
import type { CourseStats } from './courseDetailModels'

const props = defineProps<{
  stats: CourseStats
}>()

const items = computed(() => [
  { title: '班级数', value: props.stats.classCount },
  { title: '知识点', value: props.stats.knowledgeCount },
  { title: '题目数', value: props.stats.questionCount },
  { title: '作业数', value: props.stats.examCount }
])
</script>

<style scoped>
.stat-row {
  margin-bottom: 16px;
}

.stat-card {
  text-align: center;
}
</style>
