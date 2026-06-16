<template>
  <article class="question-renderer" :class="{ 'is-readonly': readonly }">
    <header v-if="title || typeLabel || score !== undefined" class="question-renderer__header">
      <div class="question-renderer__title">
        <span v-if="title">{{ title }}</span>
        <n-tag v-if="typeLabel" size="small" :type="typeTagType" :bordered="false">{{ typeLabel }}</n-tag>
      </div>
      <n-tag v-if="score !== undefined" size="small" :bordered="false">分值 {{ score }}</n-tag>
    </header>

    <p class="question-renderer__stem">{{ stem || '题干预览' }}</p>

    <section class="question-renderer__body">
      <n-radio-group
        v-if="renderMode === 'singleChoice'"
        :value="singleValue"
        class="question-renderer__options"
        :disabled="readonly"
        @update:value="updateSingleAnswer"
      >
        <n-radio
          v-for="option in normalizedOptions"
          :key="option.value"
          :value="option.value"
          class="question-renderer__option"
          border
        >
          <span class="question-renderer__option-label">{{ option.label }}.</span>
          <span class="question-renderer__option-content">{{ option.content }}</span>
        </n-radio>
      </n-radio-group>

      <n-checkbox-group
        v-else-if="renderMode === 'multipleChoice'"
        :value="multipleValue"
        class="question-renderer__options"
        :disabled="readonly"
        @update:value="updateMultipleAnswer"
      >
        <n-checkbox
          v-for="option in normalizedOptions"
          :key="option.value"
          :value="option.value"
          class="question-renderer__option"
          border
        >
          <span class="question-renderer__option-label">{{ option.label }}.</span>
          <span class="question-renderer__option-content">{{ option.content }}</span>
        </n-checkbox>
      </n-checkbox-group>

      <n-radio-group
        v-else-if="renderMode === 'trueFalse'"
        :value="singleValue"
        class="question-renderer__options"
        :disabled="readonly"
        @update:value="updateSingleAnswer"
      >
        <n-radio
          v-for="option in trueFalseOptions"
          :key="option.value"
          :value="option.value"
          class="question-renderer__option"
          border
        >
          <span class="question-renderer__option-content">{{ option.content }}</span>
        </n-radio>
      </n-radio-group>

      <n-input
        v-else-if="renderMode === 'fillBlank'"
        :value="singleValue"
        :readonly="readonly"
        :placeholder="readonly ? '填空题答案区域' : '请输入答案'"
        type="textarea"
        :autosize="{ minRows: 2, maxRows: 4 }"
        @update:value="updateSingleAnswer"
      />

      <n-input
        v-else
        :value="singleValue"
        :readonly="readonly"
        :placeholder="readonly ? '简答题答案区域' : '请输入答案解析'"
        type="textarea"
        :rows="6"
        @update:value="updateSingleAnswer"
      />
    </section>

    <footer v-if="showAnswer || analysis" class="question-renderer__answer">
      <div v-if="showAnswer" class="question-renderer__answer-line">
        <span>答案</span>
        <strong>{{ answerDisplay || '未填写' }}</strong>
      </div>
      <p v-if="analysis">{{ analysis }}</p>
    </footer>
  </article>
</template>

<script setup lang="ts">
/**
 * 教师端与学生端共用题目渲染组件。
 *
 * :Project: adaptive-edu
 * :File: QuestionRenderer.vue
 * :Author: Qintsg
 * :Date: 2026-06-16
 */
import { computed } from 'vue'
import {
  NCheckbox,
  NCheckboxGroup,
  NInput,
  NRadio,
  NRadioGroup,
  NTag
} from 'naive-ui'
import type { QuestionAnswerValue, QuestionRendererOption, QuestionTagType } from './questionRendererModels'

type RenderMode = 'singleChoice' | 'multipleChoice' | 'trueFalse' | 'fillBlank' | 'shortAnswer'

const props = withDefaults(defineProps<{
  stem: string
  type?: string
  typeLabel?: string
  typeTagType?: QuestionTagType
  score?: number | string
  options?: QuestionRendererOption[]
  modelValue?: QuestionAnswerValue
  readonly?: boolean
  showAnswer?: boolean
  answer?: QuestionAnswerValue | Record<string, unknown>
  analysis?: string
  title?: string
}>(), {
  type: 'short_answer',
  typeLabel: '',
  typeTagType: 'info',
  options: () => [],
  modelValue: '',
  readonly: false,
  showAnswer: false,
  analysis: '',
  title: ''
})

const emit = defineEmits<{
  'update:modelValue': [value: QuestionAnswerValue]
}>()

const renderMode = computed<RenderMode>(() => normalizeRenderMode(props.type, props.options.length))
const normalizedOptions = computed(() => normalizeOptions(props.options))
const trueFalseOptions = [
  { value: 'true', label: 'A', content: '正确' },
  { value: 'false', label: 'B', content: '错误' }
]

const singleValue = computed(() => {
  if (Array.isArray(props.modelValue)) return ''
  return String(props.modelValue ?? '')
})
const multipleValue = computed(() => Array.isArray(props.modelValue)
  ? props.modelValue.map(String)
  : []
)
const answerDisplay = computed(() => formatAnswer(props.answer ?? ''))

/**
 * 将题型字段映射到组件渲染模式。
 *
 * :param type: 原始题型。
 * :param optionCount: 选项数量。
 * :returns: 渲染模式。
 */
function normalizeRenderMode(type: string, optionCount: number): RenderMode {
  const normalizedType = String(type || '').toLowerCase()
  const typeMap: Record<string, RenderMode> = {
    single: 'singleChoice',
    single_choice: 'singleChoice',
    singlechoice: 'singleChoice',
    multiple: 'multipleChoice',
    multiple_choice: 'multipleChoice',
    multiplechoice: 'multipleChoice',
    true_false: 'trueFalse',
    truefalse: 'trueFalse',
    judge: 'trueFalse',
    fill_blank: 'fillBlank',
    fillblank: 'fillBlank',
    fill: 'fillBlank',
    short_answer: 'shortAnswer',
    shortanswer: 'shortAnswer',
    essay: 'shortAnswer',
    code: 'shortAnswer'
  }
  return typeMap[normalizedType] || (optionCount > 0 ? 'singleChoice' : 'shortAnswer')
}

/**
 * 统一选项结构。
 *
 * :param options: 原始选项。
 * :returns: 选项视图模型。
 */
function normalizeOptions(options: QuestionRendererOption[]): Array<{ value: string, label: string, content: string }> {
  return options.map((option, index) => {
    const fallbackLabel = String.fromCharCode(65 + index)
    const rawValue = option.value ?? option.label ?? fallbackLabel
    const value = String(rawValue)
    return {
      value,
      label: String(option.label ?? fallbackLabel),
      content: String(option.content ?? option.text ?? option.label ?? value)
    }
  }).filter(option => option.content.trim().length > 0)
}

/**
 * 同步单值答案。
 *
 * :param value: 输入值。
 * :returns: 无返回值。
 */
function updateSingleAnswer(value: string | number): void {
  emit('update:modelValue', String(value))
}

/**
 * 同步多选答案。
 *
 * :param value: 输入值。
 * :returns: 无返回值。
 */
function updateMultipleAnswer(value: Array<string | number>): void {
  emit('update:modelValue', value.map(String))
}

/**
 * 格式化答案展示。
 *
 * :param answer: 原始答案。
 * :returns: 答案文本。
 */
function formatAnswer(answer: QuestionAnswerValue | Record<string, unknown>): string {
  if (Array.isArray(answer)) return answer.map(String).join('、')
  if (answer && typeof answer === 'object') {
    const payload = answer as Record<string, unknown>
    if (Array.isArray(payload.answers)) return payload.answers.map(String).join('、')
    if (payload.answer !== undefined) return String(payload.answer)
  }
  if (answer === true) return '正确'
  if (answer === false) return '错误'
  return String(answer ?? '')
}
</script>

<style scoped>
.question-renderer {
  display: grid;
  gap: 18px;
  width: 100%;
}

.question-renderer__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.question-renderer__title {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  color: var(--text-primary);
  font-size: 16px;
  font-weight: 750;
}

.question-renderer__stem {
  max-width: 820px;
  margin: 0 auto;
  color: var(--text-primary);
  font-size: 17px;
  font-weight: 700;
  line-height: 1.75;
  text-align: center;
  overflow-wrap: anywhere;
}

.question-renderer__body {
  width: 100%;
}

.question-renderer__options {
  display: grid;
  gap: 12px;
  width: 100%;
}

.question-renderer__option {
  width: 100%;
  height: auto;
  margin: 0;
  padding: 14px 16px;
  border-color: var(--border-light);
  border-radius: var(--radius-base);
  background: var(--bg-soft);
  white-space: normal;
}

.question-renderer__option :deep(.n-radio__label),
.question-renderer__option :deep(.n-checkbox__label) {
  display: flex;
  align-items: flex-start;
  min-width: 0;
  line-height: 1.5;
  white-space: normal;
}

.question-renderer__option-label {
  flex: 0 0 auto;
  min-width: 22px;
  margin-right: 8px;
  font-weight: 750;
}

.question-renderer__option-content {
  min-width: 0;
  color: var(--text-regular);
  overflow-wrap: anywhere;
}

.question-renderer__answer {
  display: grid;
  gap: 8px;
  padding: 12px 14px;
  border: 1px solid var(--border-light);
  border-radius: var(--radius-base);
  background: var(--bg-soft);
  color: var(--text-secondary);
}

.question-renderer__answer-line {
  display: flex;
  align-items: center;
  gap: 10px;
}

.question-renderer__answer-line span {
  color: var(--text-secondary);
}

.question-renderer__answer-line strong {
  color: var(--text-primary);
}

.question-renderer__answer p {
  margin: 0;
  line-height: 1.7;
}

.question-renderer.is-readonly :deep(.n-input),
.question-renderer.is-readonly .question-renderer__option {
  cursor: default;
}

@media (max-width: 720px) {
  .question-renderer__header {
    align-items: flex-start;
    flex-direction: column;
  }

  .question-renderer__stem {
    font-size: 16px;
    text-align: left;
  }
}
</style>
