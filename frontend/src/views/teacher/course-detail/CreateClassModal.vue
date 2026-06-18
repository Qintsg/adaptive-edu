<template>
  <n-modal
    :show="show"
    preset="card"
    title="创建班级"
    :style="{ width: '420px', maxWidth: 'calc(100vw - 32px)' }"
    @update:show="$emit('update:show', $event)"
  >
    <n-form :model="form" label-placement="top">
      <n-form-item label="班级名称" required>
        <n-input :value="form.name" placeholder="请输入班级名称" @update:value="$emit('update:name', $event)" />
      </n-form-item>
      <n-form-item label="学期">
        <n-input :value="form.semester" placeholder="如：2025-2026第一学期" @update:value="$emit('update:semester', $event)" />
      </n-form-item>
    </n-form>
    <template #footer>
      <div class="modal-footer">
        <n-button @click="$emit('update:show', false)">取消</n-button>
        <n-button type="primary" @click="$emit('submit')">确定</n-button>
      </div>
    </template>
  </n-modal>
</template>

<script setup lang="ts">
/**
 * 课程详情创建班级弹窗。
 *
 * :Project: adaptive-edu
 * :File: CreateClassModal.vue
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import type { ClassForm } from './courseDetailModels'

defineProps<{
  show: boolean
  form: ClassForm
}>()

defineEmits<{
  'update:show': [show: boolean]
  'update:name': [name: string]
  'update:semester': [semester: string]
  submit: []
}>()
</script>

<style scoped>
.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
}
</style>
