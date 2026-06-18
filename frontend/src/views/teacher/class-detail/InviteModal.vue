<template>
  <n-modal
    :show="show"
    preset="card"
    title="邀请学生加入班级"
    :mask-closable="!submitting"
    :style="{ width: '420px', maxWidth: 'calc(100vw - 32px)' }"
    @update:show="$emit('update:show', $event)"
  >
    <n-form :model="form" label-placement="top">
      <n-form-item label="有效天数">
        <n-input-number
          :value="form.expiresDays"
          :min="1"
          :max="365"
          :step="1"
          class="full-control"
          @update:value="$emit('update:expires-days', Number($event ?? 1))"
        />
      </n-form-item>
      <n-form-item label="使用次数">
        <n-input-number
          :value="form.maxUses"
          :min="0"
          :max="10000"
          :step="1"
          class="full-control"
          @update:value="$emit('update:max-uses', Number($event ?? 0))"
        />
        <div class="form-tip">填 0 表示不限次数，建议按班级人数设置。</div>
      </n-form-item>
    </n-form>
    <template #footer>
      <div class="modal-footer">
        <n-button :disabled="submitting" @click="$emit('update:show', false)">取消</n-button>
        <n-button type="primary" :loading="submitting" @click="$emit('submit')">生成邀请码</n-button>
      </div>
    </template>
  </n-modal>
</template>

<script setup lang="ts">
/**
 * 班级邀请码生成弹窗。
 *
 * :Project: adaptive-edu
 * :File: InviteModal.vue
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import type { InviteForm } from './classDetailModels'

defineProps<{
  show: boolean
  submitting: boolean
  form: InviteForm
}>()

defineEmits<{
  'update:show': [show: boolean]
  'update:expires-days': [expiresDays: number]
  'update:max-uses': [maxUses: number]
  submit: []
}>()
</script>

<style scoped>
.full-control {
  width: 100%;
}

.form-tip {
  margin-top: 6px;
  color: var(--fl-color-neutral-foreground-3);
  font-size: 12px;
  line-height: 1.5;
}

.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
}
</style>
