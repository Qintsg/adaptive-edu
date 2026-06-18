<template>
  <div class="dashboard-view">
    <div class="dashboard-stack">
      <n-card class="welcome-card" :bordered="false">
        <div class="welcome-content">
          <div class="welcome-text">
            <p>{{ greeting }}</p>
            <h1>{{ username }}，下一步已经排好了</h1>
          </div>
          <n-button type="primary" :disabled="!hasCourse" @click="goToContinue">
            <template #icon>
              <n-icon><PlayCircle24Regular /></n-icon>
            </template>
            继续学习
          </n-button>
        </div>
      </n-card>

      <n-alert
        v-if="!hasCourse"
        title="请先选择课程"
        type="info"
        show-icon
        description="请在左上角课程选择器中选择课程后查看学习数据。"
        :closable="false"
      />

      <SectionCard
        v-else-if="hasError"
        status="error"
        title="学习中心"
        :error-description="errorMessage"
        @retry="loadDashboardData"
      />

      <template v-else>
        <div class="stats-grid">
          <n-card v-for="stat in stats" :key="stat.label" class="stat-card" :bordered="false">
            <n-icon :component="stat.icon" />
            <span>
              <strong>{{ stat.value }}</strong>
              <small>{{ stat.label }}</small>
            </span>
          </n-card>
        </div>

        <div class="primary-grid">
          <ContinueLearningCard
            :node="overview.continueNode"
            :status="loading ? 'loading' : overview.continueNode ? 'ready' : 'empty'"
            @continue="goToContinue"
            @open="goTo"
          />
          <TodoListCard
            :todos="overview.todos"
            :status="loading ? 'loading' : overview.todos.length ? 'ready' : 'empty'"
            @open="goToTodo"
          />
          <MasteryOverviewCard
            :radar-data="overview.radarData"
            :weak-points="overview.weakPoints"
            :status="loading ? 'loading' : overview.weakPoints.length || overview.radarData.length ? 'ready' : 'empty'"
            @open="goTo"
          />
        </div>

        <div class="secondary-grid">
          <ActivityOverviewCard
            :activity="overview.activity"
            :status="loading ? 'loading' : overview.activity.some(item => item.total > 0) ? 'ready' : 'empty'"
          />
          <FeedbackSummaryCard
            :feedback="overview.feedback"
            :status="loading ? 'loading' : overview.feedback ? 'ready' : 'empty'"
            @open="goTo"
          />
          <AgentEntryCard
            :agent-run="overview.agentRun"
            :status="loading ? 'loading' : overview.agentRun ? 'ready' : 'empty'"
            @open="goTo"
          />
          <QuickActionsCard @open="goTo" />
        </div>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * 学生仪表盘视图。
 *
 * :Project: adaptive-edu
 * :File: DashboardView.vue
 * :Author: Qintsg
 * :Date: 2026-06-13
 */
import { computed } from 'vue'
import {
  Checkmark24Regular,
  ClipboardTask24Regular,
  PlayCircle24Regular,
  Timer24Regular,
  Trophy24Regular
} from '@vicons/fluent'
import { NAlert, NButton, NCard, NIcon } from 'naive-ui'

import SectionCard from '@/components/common/SectionCard.vue'
import ActivityOverviewCard from './dashboard/ActivityOverviewCard.vue'
import AgentEntryCard from './dashboard/AgentEntryCard.vue'
import ContinueLearningCard from './dashboard/ContinueLearningCard.vue'
import FeedbackSummaryCard from './dashboard/FeedbackSummaryCard.vue'
import MasteryOverviewCard from './dashboard/MasteryOverviewCard.vue'
import QuickActionsCard from './dashboard/QuickActionsCard.vue'
import TodoListCard from './dashboard/TodoListCard.vue'
import { useDashboardView } from './dashboard/useDashboardView'

const {
  errorMessage,
  goTo,
  goToContinue,
  goToTodo,
  greeting,
  hasCourse,
  hasError,
  loadDashboardData,
  loading,
  overview,
  username
} = useDashboardView()

const stats = computed(() => [
  { label: '学习进度', value: `${overview.value.progressPercent}%`, icon: Trophy24Regular },
  { label: '已掌握知识点', value: overview.value.masteredPoints, icon: Checkmark24Regular },
  { label: '累计学习时长', value: `${overview.value.studyHours}h`, icon: Timer24Regular },
  { label: '完成节点', value: `${overview.value.completedTasks}/${overview.value.totalNodes}`, icon: ClipboardTask24Regular }
])
</script>

<style scoped src="./DashboardView.css"></style>
