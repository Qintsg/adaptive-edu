<template>
  <n-modal
    :show="show"
    preset="card"
    :title="editing ? '编辑公告' : '发布公告'"
    :style="{ width: '500px', maxWidth: 'calc(100vw - 32px)' }"
    @update:show="$emit('update:show', $event)"
  >
    <n-form :model="form" label-placement="top">
      <n-form-item label="标题">
        <n-input :value="form.title" placeholder="请输入公告标题" maxlength="200" @update:value="$emit('update:title', $event)" />
      </n-form-item>
      <n-form-item label="内容">
        <n-input :value="form.content" type="textarea" :rows="5" placeholder="请输入公告内容" @update:value="$emit('update:content', $event)" />
      </n-form-item>
    </n-form>
    <template #footer>
      <div class="modal-footer">
        <n-button @click="$emit('update:show', false)">取消</n-button>
        <n-button type="primary" :loading="submitting" @click="$emit('submit')">
          {{ editing ? '保存' : '发布' }}
        </n-button>
      </div>
    </template>
  </n-modal>
</template>

<script setup lang="ts">
/**
 * 班级公告编辑弹窗。
 *
 * :Project: adaptive-edu
 * :File: AnnouncementModal.vue
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import type { AnnouncementForm } from './classDetailModels'

defineProps<{
  show: boolean
  editing: boolean
  submitting: boolean
  form: AnnouncementForm
}>()

defineEmits<{
  'update:show': [show: boolean]
  'update:title': [title: string]
  'update:content': [content: string]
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
