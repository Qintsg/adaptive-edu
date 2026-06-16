<template>
  <n-card class="question-card" shadow="never">
    <template #header>
      <div class="question-card__header">
        <div>
          <span class="question-card__index">
            第 {{ currentIndex + 1 }} 题
            <span>/ {{ totalCount }}</span>
          </span>
          <n-tag :type="question.questionTagType" :bordered="false">
            {{ question.questionTypeText }}
          </n-tag>
        </div>
        <div class="question-card__tools">
          <n-tag size="small" :bordered="false">分值 {{ question.score }}</n-tag>
          <n-button secondary :type="marked ? 'warning' : 'default'" @click="emit('toggle-mark')">
            <template #icon>
              <n-icon><Flag /></n-icon>
            </template>
            {{ marked ? '已标记' : '标记待查' }}
          </n-button>
        </div>
      </div>
    </template>

    <QuestionRenderer
      :model-value="modelValue"
      :stem="question.stem"
      :type="question.answerMode"
      :type-label="question.questionTypeText"
      :type-tag-type="question.questionTagType"
      :score="question.score"
      :options="questionRendererOptions"
      @update:model-value="updateAnswer"
    />

    <template #footer>
      <div class="question-card__footer">
        <n-button :disabled="currentIndex === 0" @click="emit('prev')">
          <template #icon>
            <n-icon><ArrowLeft /></n-icon>
          </template>
          上一道题
        </n-button>
        <n-button type="primary" @click="emit('next')">
          {{ isLastQuestion ? '检查并交卷' : '下一道题' }}
          <template v-if="!isLastQuestion" #icon>
            <n-icon><ArrowRight /></n-icon>
          </template>
        </n-button>
      </div>
    </template>
  </n-card>
</template>

<script setup lang="ts">
/**
 * 考试题目作答面板。
 *
 * :Project: adaptive-edu
 * :File: ExamQuestionPanel.vue
 * :Author: Qintsg
 * :Date: 2026-06-14
 */
import { computed } from 'vue'
import {
  NButton,
  NCard,
  NIcon,
  NTag
} from 'naive-ui'
import {
  ArrowLeft24Regular as ArrowLeft,
  ArrowRight24Regular as ArrowRight,
  Flag24Regular as Flag
} from '@vicons/fluent'

import type { ExamAnswerValue, ExamQuestionModel } from '../examTakingModels'
import QuestionRenderer from '@/components/question/QuestionRenderer.vue'
import type { QuestionAnswerValue } from '@/components/question/questionRendererModels'

const props = defineProps<{
  question: ExamQuestionModel
  modelValue: ExamAnswerValue
  currentIndex: number
  totalCount: number
  marked: boolean
  isLastQuestion: boolean
}>()

const emit = defineEmits<{
  'update:modelValue': [value: ExamAnswerValue]
  'toggle-mark': []
  prev: []
  next: []
}>()

const questionRendererOptions = computed(() => props.question.optionList.map(option => ({
  value: option.optionValue,
  label: option.optionLabel,
  content: option.optionContent
})))

/**
 * 向父级同步当前题答案。
 *
 * :param value: Naive UI 输入值。
 * :returns: 无返回值。
 */
function updateAnswer(value: QuestionAnswerValue): void {
  if (Array.isArray(value)) {
    emit('update:modelValue', value.map(String))
    return
  }
  emit('update:modelValue', String(value))
}
</script>

<style scoped>
.question-card {
  min-height: 520px;
  border: 1px solid var(--border-light);
  border-radius: var(--radius-base);
  background: var(--bg-card);
}

.question-card__header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 14px;
}

.question-card__header > div {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.question-card__index {
  color: var(--text-primary);
  font-size: 18px;
  font-weight: 750;
}

.question-card__index span {
  color: var(--text-secondary);
  font-size: 14px;
  font-weight: 500;
}

.question-card__tools {
  flex-wrap: wrap;
  justify-content: flex-end;
}

.question-card__footer {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding-top: 4px;
}

@media (max-width: 720px) {
  .question-card {
    min-height: 0;
  }

  .question-card__header,
  .question-card__footer {
    align-items: stretch;
    flex-direction: column;
  }

  .question-card__header > div {
    justify-content: space-between;
  }

}
</style>
