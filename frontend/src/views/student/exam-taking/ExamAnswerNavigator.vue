<template>
  <n-card class="answer-navigator" shadow="never">
    <template #header>
      <div class="answer-navigator__header">
        <span>答题卡</span>
        <n-button type="primary" text :loading="submitting" :disabled="submitting" @click="emit('submit')">
          提交作业
        </n-button>
      </div>
    </template>

    <div class="answer-navigator__grid">
      <button
        v-for="item in items"
        :key="item.questionId"
        class="answer-navigator__cell"
        :class="{
          'is-current': item.current,
          'is-answered': item.answered,
          'is-marked': item.marked
        }"
        type="button"
        :aria-label="`跳转到第 ${item.index + 1} 题`"
        @click="emit('go', item.index)"
      >
        {{ item.index + 1 }}
      </button>
    </div>

    <div class="answer-navigator__legend">
      <span><i class="legend-dot is-current"></i>当前</span>
      <span><i class="legend-dot is-answered"></i>已答</span>
      <span><i class="legend-dot is-marked"></i>待查</span>
      <span><i class="legend-dot"></i>未答</span>
    </div>

    <div class="answer-navigator__summary">
      <n-statistic label="已答题数" :value="answeredCount" />
      <n-statistic label="待查题数" :value="markedCount" />
    </div>
  </n-card>
</template>

<script setup lang="ts">
/**
 * 考试答题导航卡。
 *
 * :Project: adaptive-edu
 * :File: ExamAnswerNavigator.vue
 * :Author: Qintsg
 * :Date: 2026-06-14
 */
import { computed } from 'vue'
import {
  NButton,
  NCard,
  NStatistic
} from 'naive-ui'

import type { ExamNavigationItemModel } from '../examTakingModels'

const props = defineProps<{
  items: ExamNavigationItemModel[]
  submitting: boolean
}>()

const emit = defineEmits<{
  go: [index: number]
  submit: []
}>()

const answeredCount = computed(() => props.items.filter(item => item.answered).length)
const markedCount = computed(() => props.items.filter(item => item.marked).length)
</script>

<style scoped>
.answer-navigator {
  border: 1px solid var(--border-light);
  border-radius: var(--radius-base);
  background: var(--bg-card);
}

.answer-navigator__header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  font-weight: 750;
}

.answer-navigator__grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 8px;
}

.answer-navigator__cell {
  position: relative;
  display: grid;
  place-items: center;
  width: 100%;
  aspect-ratio: 1;
  border: 1px solid var(--border-light);
  border-radius: var(--radius-small);
  background: var(--bg-soft);
  color: var(--text-secondary);
  cursor: pointer;
  font: inherit;
  font-weight: 700;
  transition: border-color 0.2s ease, background 0.2s ease, color 0.2s ease;
}

.answer-navigator__cell:hover {
  border-color: var(--primary-color);
  color: var(--primary-color);
}

.answer-navigator__cell.is-answered {
  border-color: color-mix(in srgb, var(--success-color), transparent 45%);
  background: color-mix(in srgb, var(--success-color), transparent 88%);
  color: var(--success-color);
}

.answer-navigator__cell.is-current {
  border-color: var(--primary-color);
  background: var(--bg-hover);
  color: var(--primary-color);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--primary-color), transparent 78%);
}

.answer-navigator__cell.is-marked::after {
  position: absolute;
  top: 4px;
  right: 4px;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--warning-color);
  content: '';
}

.answer-navigator__legend {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 8px;
  margin-top: 16px;
  padding-top: 14px;
  border-top: 1px solid var(--border-light);
  color: var(--text-secondary);
  font-size: 12px;
}

.answer-navigator__legend span {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.legend-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--border-color);
}

.legend-dot.is-current {
  background: var(--primary-color);
}

.legend-dot.is-answered {
  background: var(--success-color);
}

.legend-dot.is-marked {
  background: var(--warning-color);
}

.answer-navigator__summary {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
  margin-top: 16px;
}

@media (max-width: 960px) {
  .answer-navigator__grid {
    grid-template-columns: repeat(8, minmax(34px, 1fr));
  }
}

@media (max-width: 520px) {
  .answer-navigator__grid {
    grid-template-columns: repeat(5, minmax(0, 1fr));
  }
}
</style>
