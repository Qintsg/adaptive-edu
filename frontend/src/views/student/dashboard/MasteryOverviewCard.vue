<template>
  <SectionCard
    title="掌握度速览"
    description="最近更新的掌握度与最薄弱知识点"
    :status="status"
    empty-title="暂无掌握度数据"
    empty-description="完成课程知识测评后会展示掌握度雷达和薄弱点。"
  >
    <div class="mastery-card">
      <RadarChart :data="radarData" height="260px" />
      <div class="weak-point-list">
        <button
          v-for="point in weakPoints"
          :key="point.id"
          class="weak-point"
          type="button"
          @click="$emit('open', point.actionUrl)"
        >
          <span>
            <strong>{{ point.name }}</strong>
            <small v-if="point.chapter">{{ point.chapter }}</small>
          </span>
          <n-tag type="warning" size="small">{{ point.masteryPercent }}%</n-tag>
        </button>
      </div>
    </div>
  </SectionCard>
</template>

<script setup lang="ts">
/**
 * Dashboard 掌握度速览卡。
 *
 * :Project: adaptive-edu
 * :File: MasteryOverviewCard.vue
 * :Author: Qintsg
 * :Date: 2026-06-13
 */
import { NTag } from 'naive-ui'

import RadarChart from '@/components/charts/RadarChart.vue'
import SectionCard from '@/components/common/SectionCard.vue'
import type { DashboardRadarItem, DashboardWeakPoint } from './dashboardModels'

defineProps<{
  radarData: DashboardRadarItem[]
  weakPoints: DashboardWeakPoint[]
  status: 'ready' | 'loading' | 'empty' | 'error'
}>()

defineEmits<{
  open: [url: string]
}>()
</script>
