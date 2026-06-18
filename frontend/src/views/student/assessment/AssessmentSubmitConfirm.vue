<template>
  <n-modal :show="show" preset="card" :title="title" class="assessment-submit-confirm" @update:show="emitClose">
    <p class="assessment-submit-confirm__summary">
      已答 {{ answeredCount }} / {{ total }} 题
      <template v-if="unansweredIndices.length > 0">，还有 {{ unansweredIndices.length }} 题未作答。</template>
      <template v-else>，已完成全部题目。</template>
    </p>
    <div v-if="unansweredIndices.length > 0" class="assessment-submit-confirm__unanswered">
      <span class="assessment-submit-confirm__label">未答题号</span>
      <div class="assessment-submit-confirm__chips">
        <n-button
          v-for="index in unansweredIndices"
          :key="index"
          size="small"
          secondary
          type="warning"
          @click="$emit('go', index)"
        >
          {{ index + 1 }}
        </n-button>
      </div>
    </div>
    <n-alert :closable="false" type="info">
      {{ hint }}
    </n-alert>
    <template #footer>
      <div class="assessment-submit-confirm__footer">
        <n-button @click="$emit('cancel')">继续检查</n-button>
        <n-button type="primary" :loading="loading" @click="$emit('confirm')">
          {{ loading ? loadingText : confirmText }}
        </n-button>
      </div>
    </template>
  </n-modal>
</template>

<script setup lang="ts">
/**
 * 测评提交确认弹窗。
 *
 * :Project: adaptive-edu
 * :File: AssessmentSubmitConfirm.vue
 * :Author: Qintsg
 * :Date: 2026-06-13
 */
import { NAlert, NButton, NModal } from 'naive-ui'

withDefaults(defineProps<{
  show: boolean
  title?: string
  answeredCount: number
  total: number
  unansweredIndices: number[]
  loading?: boolean
  hint?: string
  confirmText?: string
  loadingText?: string
}>(), {
  title: '提交测评',
  hint: '提交后系统会基于本次作答更新你的学习状态。',
  confirmText: '确认提交',
  loadingText: '提交中...'
})

const emit = defineEmits<{
  cancel: []
  close: []
  confirm: []
  go: [index: number]
}>()

/**
 * 处理 modal show 同步事件。
 *
 * :param nextShow: 弹窗显示状态。
 * :returns: 无返回值。
 */
function emitClose(nextShow: boolean): void {
  if (!nextShow) emit('close')
}
</script>

<style scoped>
.assessment-submit-confirm {
  max-width: 520px;
}

.assessment-submit-confirm__summary {
  margin: 0 0 16px;
  color: var(--text-primary);
  line-height: 1.7;
}

.assessment-submit-confirm__unanswered {
  display: grid;
  gap: 10px;
  margin-bottom: 16px;
}

.assessment-submit-confirm__label {
  color: var(--text-secondary);
  font-size: 13px;
}

.assessment-submit-confirm__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.assessment-submit-confirm__footer {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
}
</style>
