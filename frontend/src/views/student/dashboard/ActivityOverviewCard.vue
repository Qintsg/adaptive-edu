<template>
  <SectionCard
    title="近 7 天活动"
    description="由节点进度更新和作业提交记录汇总"
    :status="status"
    empty-title="暂无活动"
    empty-description="开始学习节点或提交作业后会出现活动轨迹。"
  >
    <div class="activity-bars" aria-label="最近 7 天学习活动">
      <div v-for="item in activity" :key="item.date" class="activity-day">
        <div class="activity-day__bar-wrap">
          <span class="activity-day__bar" :style="{ height: `${Math.max(item.intensity, 6)}%` }"></span>
        </div>
        <strong>{{ item.total }}</strong>
        <span>{{ item.label }}</span>
      </div>
    </div>
  </SectionCard>
</template>

<script setup lang="ts">
/**
 * Dashboard 最近活动卡。
 *
 * :Project: adaptive-edu
 * :File: ActivityOverviewCard.vue
 * :Author: Qintsg
 * :Date: 2026-06-13
 */
import SectionCard from '@/components/common/SectionCard.vue'
import type { DashboardActivityItem } from './dashboardModels'

defineProps<{
  activity: DashboardActivityItem[]
  status: 'ready' | 'loading' | 'empty' | 'error'
}>()
</script>
