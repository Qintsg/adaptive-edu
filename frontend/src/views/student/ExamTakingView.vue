<template>
  <div class="exam-taking-view">
    <n-spin
      :show="loading || submitting"
      :description="submitting ? '正在交卷并计算成绩，AI 反馈报告会稍后补齐...' : '正在加载作业...'"
    >
      <ExamTakingHeader
        :title="examInfo.titleText"
        :answered-count="respondedCount"
        :total-count="questions.length"
        :progress-percent="progressPercent"
        :time-text="formatTime(remainingTime)"
        :warning="isTimeWarning"
        :sync-text="syncText"
      />

      <main class="exam-taking-view__container">
        <n-alert v-if="restoreNotice" type="success" :bordered="false" class="exam-taking-view__alert">
          {{ restoreNotice }}
        </n-alert>
        <n-alert
          v-else-if="serverDraftState === 'failed'"
          type="warning"
          :bordered="false"
          class="exam-taking-view__alert"
        >
          {{ serverDraftError || '云端草稿暂时不可用，本机草稿仍会自动保存。' }}
        </n-alert>

        <div class="exam-taking-view__layout">
          <section class="exam-taking-view__question">
            <ExamQuestionPanel
              v-if="currentQuestion"
              v-model="currentAnswer"
              :question="currentQuestion"
              :current-index="currentIndex"
              :total-count="questions.length"
              :marked="isCurrentQuestionMarked"
              :is-last-question="isLastQuestion"
              @toggle-mark="toggleCurrentMark"
              @prev="prevQuestion"
              @next="nextQuestion"
            />

            <n-empty v-else-if="loadError" :description="loadError">
              <template #extra>
                <n-button type="primary" @click="loadExamData">重新加载</n-button>
              </template>
            </n-empty>

            <n-empty v-else description="暂无题目" />
          </section>

          <aside class="exam-taking-view__aside">
            <ExamAnswerNavigator
              :items="navigationItems"
              :submitting="submitting"
              @go="goToQuestion"
              @submit="submitExam"
            />

            <n-card class="exam-taking-view__tips" shadow="never">
              <div class="exam-taking-view__tip">
                <n-icon><Info /></n-icon>
                <span>答案会即时写入本机草稿，并定时同步云端；交卷后不可修改。</span>
              </div>
            </n-card>
          </aside>
        </div>
      </main>
    </n-spin>
  </div>
</template>

<script setup lang="ts">
/**
 * 学生端考试作答页。
 *
 * :Project: adaptive-edu
 * :File: ExamTakingView.vue
 * :Author: Qintsg
 * :Date: 2026-06-14
 */
import {
  NAlert,
  NButton,
  NCard,
  NEmpty,
  NIcon,
  NSpin
} from 'naive-ui'
import { Info24Regular as Info } from '@vicons/fluent'

import ExamAnswerNavigator from './exam-taking/ExamAnswerNavigator.vue'
import ExamQuestionPanel from './exam-taking/ExamQuestionPanel.vue'
import ExamTakingHeader from './exam-taking/ExamTakingHeader.vue'
import { useExamTaking } from './useExamTaking'

const {
  currentAnswer,
  currentIndex,
  currentQuestion,
  examInfo,
  formatTime,
  goToQuestion,
  isCurrentQuestionMarked,
  isLastQuestion,
  isTimeWarning,
  loadError,
  loadExamData,
  loading,
  navigationItems,
  nextQuestion,
  prevQuestion,
  progressPercent,
  questions,
  remainingTime,
  respondedCount,
  restoreNotice,
  serverDraftError,
  serverDraftState,
  submitExam,
  submitting,
  syncText,
  toggleCurrentMark
} = useExamTaking()
</script>

<style scoped src="./ExamTakingView.css"></style>
