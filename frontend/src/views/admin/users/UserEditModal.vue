<template>
  <n-modal
    :show="show"
    preset="card"
    :title="isEditing ? '编辑用户' : '添加用户'"
    class="user-edit-modal"
    :style="{ width: '500px', maxWidth: 'calc(100vw - 32px)' }"
    @update:show="emit('update:show', $event)"
    @after-leave="restoreForm"
  >
    <n-form ref="formRef" :model="localForm" :rules="rules" label-placement="top">
      <n-form-item label="用户名" path="username">
        <n-input v-model:value="localForm.username" placeholder="请输入用户名" :disabled="isEditing" />
      </n-form-item>
      <n-form-item label="姓名">
        <n-input v-model:value="localForm.realName" placeholder="请输入真实姓名" />
      </n-form-item>
      <n-form-item label="邮箱" path="email">
        <n-input v-model:value="localForm.email" placeholder="请输入邮箱" />
      </n-form-item>
      <n-form-item label="手机号">
        <n-input v-model:value="localForm.phone" placeholder="请输入手机号" />
      </n-form-item>
      <n-form-item label="密码" path="password">
        <n-input
          v-model:value="localForm.password"
          type="password"
          show-password-on="click"
          :placeholder="isEditing ? '留空则不修改' : '请输入密码'"
        />
      </n-form-item>
      <n-form-item label="角色" path="roleCode">
        <n-select v-model:value="localForm.roleCode" :options="roleOptions" />
      </n-form-item>
    </n-form>
    <template #footer>
      <div class="modal-footer">
        <n-button @click="emit('update:show', false)">取消</n-button>
        <n-button type="primary" :loading="loading" @click="submit">保存</n-button>
      </div>
    </template>
  </n-modal>
</template>

<script setup lang="ts">
/**
 * 用户新增/编辑弹窗。
 *
 * :Project: adaptive-edu
 * :File: UserEditModal.vue
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import { reactive, ref, watch } from 'vue'
import type { FormInst, FormRules, SelectOption } from 'naive-ui'

import type { AdminUserForm } from './types'

const props = defineProps<{
  show: boolean
  loading: boolean
  isEditing: boolean
  modelValue: AdminUserForm
}>()

const emit = defineEmits<{
  'update:show': [value: boolean]
  submit: [value: AdminUserForm]
}>()

const roleOptions: SelectOption[] = [
  { label: '学生', value: 'student' },
  { label: '教师', value: 'teacher' },
  { label: '管理员', value: 'admin' }
]

const formRef = ref<FormInst | null>(null)
const localForm = reactive<AdminUserForm>({ ...props.modelValue })

const rules: FormRules = {
  username: {
    required: true,
    message: '请输入用户名',
    trigger: ['input', 'blur']
  },
  password: {
    validator: () => props.isEditing || Boolean(localForm.password.trim()),
    message: '请输入密码',
    trigger: ['input', 'blur']
  },
  roleCode: {
    required: true,
    message: '请选择角色',
    trigger: ['change', 'blur']
  },
  email: {
    validator: (_rule, value: string) => !value || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),
    message: '请输入有效邮箱',
    trigger: ['input', 'blur']
  }
}

/**
 * 将父级表单值同步到本地可编辑副本。
 *
 * :returns: 无返回值。
 */
function restoreForm(): void {
  Object.assign(localForm, props.modelValue)
  formRef.value?.restoreValidation()
}

/**
 * 校验并提交表单。
 *
 * :returns: 无返回值。
 */
async function submit(): Promise<void> {
  await formRef.value?.validate()
  emit('submit', { ...localForm })
}

watch(
  () => props.modelValue,
  restoreForm,
  { deep: true }
)
</script>

<style scoped>
.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
}
</style>
