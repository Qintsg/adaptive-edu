<template>
  <header class="exam-taking-header">
    <div class="exam-taking-header__title">
      <n-icon class="exam-taking-header__icon">
        <Document />
      </n-icon>
      <div>
        <h2>{{ title }}</h2>
        <p>{{ answeredCount }} / {{ totalCount }} 已答 · {{ syncText }}</p>
      </div>
    </div>

    <div class="exam-taking-header__meta">
      <n-progress
        class="exam-taking-header__progress"
        type="line"
        :percentage="progressPercent"
        :height="8"
        :border-radius="4"
        :show-indicator="false"
      />
      <div class="exam-taking-header__timer" :class="{ 'is-warning': warning }">
        <n-icon>
          <Timer />
        </n-icon>
        <span>{{ timeText }}</span>
      </div>
    </div>
  </header>
</template>

<script setup lang="ts">
/**
 * 考试作答页吸顶标题栏。
 *
 * :Project: adaptive-edu
 * :File: ExamTakingHeader.vue
 * :Author: Qintsg
 * :Date: 2026-06-14
 */
import { NIcon, NProgress } from 'naive-ui'
import {
  Document24Regular as Document,
  Timer24Regular as Timer
} from '@vicons/fluent'

defineProps<{
  title: string
  answeredCount: number
  totalCount: number
  progressPercent: number
  timeText: string
  warning: boolean
  syncText: string
}>()
</script>

<style scoped>
.exam-taking-header {
  position: sticky;
  top: 0;
  z-index: 20;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 18px;
  margin-bottom: 18px;
  padding: 14px clamp(16px, 3vw, 32px);
  border-bottom: 1px solid var(--border-light);
  background: var(--bg-elevated);
  backdrop-filter: blur(18px);
  box-shadow: var(--shadow-light);
}

.exam-taking-header__title {
  display: flex;
  gap: 12px;
  align-items: center;
  min-width: 0;
}

.exam-taking-header__icon {
  flex: 0 0 auto;
  color: var(--primary-color);
  font-size: 24px;
}

.exam-taking-header h2 {
  margin: 0;
  overflow: hidden;
  color: var(--text-primary);
  font-size: 18px;
  font-weight: 750;
  line-height: 1.3;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.exam-taking-header p {
  margin: 4px 0 0;
  color: var(--text-secondary);
  font-size: 13px;
}

.exam-taking-header__meta {
  display: flex;
  align-items: center;
  gap: 14px;
  flex: 0 0 auto;
}

.exam-taking-header__progress {
  width: 160px;
}

.exam-taking-header__timer {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 124px;
  padding: 7px 14px;
  border-radius: var(--radius-round);
  background: var(--bg-hover);
  color: var(--primary-color);
  font-size: 17px;
  font-weight: 750;
  justify-content: center;
}

.exam-taking-header__timer.is-warning {
  background: color-mix(in srgb, var(--warning-color), transparent 84%);
  color: var(--warning-color);
}

@media (max-width: 720px) {
  .exam-taking-header {
    align-items: stretch;
    flex-direction: column;
  }

  .exam-taking-header h2 {
    white-space: normal;
  }

  .exam-taking-header__meta {
    justify-content: space-between;
  }

  .exam-taking-header__progress {
    flex: 1;
    width: auto;
  }
}
</style>
