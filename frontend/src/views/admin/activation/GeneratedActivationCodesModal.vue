<template>
  <n-modal
    :show="show"
    preset="card"
    title="本次生成结果"
    class="generated-activation-codes-modal"
    :style="{ width: '560px', maxWidth: 'calc(100vw - 32px)' }"
    @update:show="emit('update:show', $event)"
  >
    <n-alert type="success" :bordered="false">
      已生成 {{ codes.length }} 个激活码。关闭前可复制全部或导出本次生成结果。
    </n-alert>
    <div class="result-actions">
      <n-button secondary @click="copyAll">复制全部</n-button>
      <n-button secondary @click="exportCsv">导出本次生成</n-button>
    </div>
    <n-scrollbar class="code-list">
      <n-code
        v-for="code in codes"
        :key="code"
        :code="code"
        word-wrap
      />
    </n-scrollbar>
    <template #footer>
      <div class="modal-footer">
        <n-button type="primary" @click="emit('update:show', false)">完成</n-button>
      </div>
    </template>
  </n-modal>
</template>

<script setup lang="ts">
/**
 * 激活码批量生成结果弹窗。
 *
 * :Project: adaptive-edu
 * :File: GeneratedActivationCodesModal.vue
 * :Author: Qintsg
 * :Date: 2026-06-17
 */
import { buildCsv, downloadFile } from '@/utils/csv'
import { appMessage } from '@/utils/feedback'

const props = defineProps<{
  show: boolean
  codes: string[]
}>()

const emit = defineEmits<{
  'update:show': [value: boolean]
}>()

/**
 * 复制全部激活码。
 *
 * :returns: 无返回值。
 */
async function copyAll(): Promise<void> {
  try {
    await navigator.clipboard.writeText(props.codes.join('\n'))
    appMessage.success('本次生成的激活码已复制')
  } catch {
    appMessage.warning('当前环境不支持自动复制，请在列表中手动复制')
  }
}

/**
 * 导出本次生成的激活码。
 *
 * :returns: 无返回值。
 */
function exportCsv(): void {
  const csv = buildCsv(['激活码'], props.codes.map(code => [code]))
  downloadFile(csv, 'activation-codes-generated.csv')
}
</script>

<style scoped>
.result-actions {
  display: flex;
  gap: 8px;
  margin: 14px 0;
}

.code-list {
  max-height: 260px;
  border: 1px solid var(--border-light);
  border-radius: 6px;
  padding: 10px;
  background: var(--bg-soft);
}

.code-list :deep(.n-code) {
  display: block;
  margin-bottom: 8px;
}

.modal-footer {
  display: flex;
  justify-content: flex-end;
}
</style>
