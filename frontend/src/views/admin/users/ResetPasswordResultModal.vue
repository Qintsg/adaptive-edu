<template>
  <n-modal
    :show="show"
    preset="card"
    title="临时密码"
    class="reset-password-result-modal"
    :style="{ width: '440px', maxWidth: 'calc(100vw - 32px)' }"
    @update:show="emit('update:show', $event)"
  >
    <n-alert type="warning" :bordered="false">
      临时密码仅展示一次。关闭弹窗前请复制并通过安全渠道发送给用户。
    </n-alert>
    <n-input-group class="password-field">
      <n-input :value="password" readonly />
      <n-button type="primary" @click="copyPassword">复制</n-button>
    </n-input-group>
    <template #footer>
      <div class="modal-footer">
        <n-button type="primary" @click="emit('update:show', false)">我已保存</n-button>
      </div>
    </template>
  </n-modal>
</template>

<script setup lang="ts">
/**
 * 重置密码结果弹窗。
 *
 * :Project: adaptive-edu
 * :File: ResetPasswordResultModal.vue
 * :Author: Qintsg
 * :Date: 2026-06-17
 */
import { appMessage } from '@/utils/feedback'

const props = defineProps<{
  show: boolean
  password: string
}>()

const emit = defineEmits<{
  'update:show': [value: boolean]
}>()

/**
 * 复制临时密码。
 *
 * :returns: 无返回值。
 */
async function copyPassword(): Promise<void> {
  try {
    await navigator.clipboard.writeText(props.password)
    appMessage.success('临时密码已复制')
  } catch {
    appMessage.warning('当前环境不支持自动复制，请在输入框中手动复制')
  }
}
</script>

<style scoped>
.password-field {
  margin-top: 16px;
}

.modal-footer {
  display: flex;
  justify-content: flex-end;
}
</style>
