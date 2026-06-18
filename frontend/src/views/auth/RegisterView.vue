<template>
  <div class="register-view">
    <h2 class="form-title">创建新账号</h2>
    <p class="form-desc">注册账号，加入自适应学习系统</p>

    <n-steps :current="currentStep" size="small" class="register-steps">
      <n-step title="账号信息" />
      <n-step title="身份确认" />
      <n-step title="确认创建" />
    </n-steps>

    <n-form ref="formRef" :model="form" :rules="rules" class="register-form" @submit.prevent="handleRegister">
      <section v-show="currentStep === 1" class="register-step-panel">
        <n-form-item path="username">
          <n-input ref="usernameInputRef" v-model:value="form.username" placeholder="请输入用户名" size="large" clearable>
            <template #prefix>
              <AppIcon name="User" />
            </template>
          </n-input>
        </n-form-item>

        <n-form-item path="email">
          <n-input v-model:value="form.email" placeholder="请输入邮箱（选填）" size="large" clearable>
            <template #prefix>
              <AppIcon name="Mail" />
            </template>
          </n-input>
        </n-form-item>

        <n-form-item path="password">
          <n-input
            ref="passwordInputRef"
            v-model:value="form.password"
            type="password"
            placeholder="请输入密码（至少8位，包含大写字母和数字）"
            size="large"
            show-password-on="click"
          >
            <template #prefix>
              <AppIcon name="Lock" />
            </template>
          </n-input>
        </n-form-item>

        <n-form-item path="confirmPassword">
          <n-input
            ref="confirmPasswordInputRef"
            v-model:value="form.confirmPassword"
            type="password"
            placeholder="请再次输入密码"
            size="large"
            show-password-on="click"
            @keyup.enter="goNextStep"
          >
            <template #prefix>
              <AppIcon name="Lock" />
            </template>
          </n-input>
        </n-form-item>
      </section>

      <section v-show="currentStep === 2" class="register-step-panel">
        <n-form-item path="role">
          <div class="role-selector">
            <button
              v-for="role in roles"
              :key="role.value"
              type="button"
              class="role-card"
              :class="{ active: form.role === role.value }"
              :aria-pressed="form.role === role.value"
              @click="selectRole(role.value)"
            >
              <AppIcon class="role-icon" :name="role.icon" :size="28" />
              <span class="role-label">{{ role.label }}</span>
            </button>
          </div>
        </n-form-item>

        <n-alert
          v-if="needActivationCode"
          type="info"
          title="教师注册需要激活码"
          description="请向管理员获取教师激活码，激活码只能用于对应身份注册。"
          :bordered="false"
          class="activation-hint"
        />

        <n-form-item v-if="needActivationCode" path="activationCode">
          <n-input
            ref="activationCodeInputRef"
            v-model:value="form.activationCode"
            placeholder="请输入激活码"
            size="large"
            @keyup.enter="goNextStep"
          >
            <template #prefix>
              <AppIcon name="Key" />
            </template>
          </n-input>
        </n-form-item>
      </section>

      <section v-show="currentStep === 3" class="register-step-panel">
        <div class="register-summary">
          <div class="summary-row">
            <span>用户名</span>
            <strong>{{ form.username || '未填写' }}</strong>
          </div>
          <div class="summary-row">
            <span>邮箱</span>
            <strong>{{ form.email || '未填写' }}</strong>
          </div>
          <div class="summary-row">
            <span>身份</span>
            <strong>{{ selectedRoleLabel }}</strong>
          </div>
          <div v-if="needActivationCode" class="summary-row">
            <span>激活码</span>
            <strong>{{ maskedActivationCode }}</strong>
          </div>
        </div>
      </section>

      <n-form-item>
        <div class="step-actions">
          <n-button v-if="currentStep > 1" secondary size="large" :disabled="loading" @click="goPreviousStep">
            上一步
          </n-button>
          <n-button v-if="currentStep < 3" type="primary" size="large" class="submit-btn" @click="goNextStep">
            下一步
          </n-button>
          <n-button v-else type="primary" size="large" class="submit-btn" :loading="loading" @click="handleRegister">
            {{ loading ? '注册中...' : '创建账号' }}
          </n-button>
        </div>
      </n-form-item>

      <div class="form-footer">
        <span>已有账号？</span>
        <router-link to="/login" class="login-link">立即登录</router-link>
      </div>
    </n-form>
  </div>
</template>

<script setup lang="ts">
/**
 * 注册视图。
 *
 * :Project: adaptive-edu
 * :File: RegisterView.vue
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import { computed, nextTick, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  NAlert,
  NButton,
  NForm,
  NFormItem,
  NInput,
  NStep,
  NSteps,
  type FormItemRule,
  type FormRules,
  type FormInst,
  type InputInst
} from 'naive-ui'

import AppIcon from '@/components/common/AppIcon.vue'
import { useUserStore } from '@/stores/user'
import { showError, showSuccess } from '@/utils/feedback'
import { getAuthErrorMessage } from './authMessages'

type RegisterRole = 'student' | 'teacher'

interface RoleOption {
  value: RegisterRole
  label: string
  icon: string
}

interface RegisterForm {
  username: string
  email: string
  password: string
  confirmPassword: string
  role: RegisterRole
  activationCode: string
}

interface RegisterPayload extends Record<string, unknown> {
  username: string
  password: string
  role: RegisterRole
  email?: string
  activation_code?: string
}

const router = useRouter()
const userStore = useUserStore()
const formRef = ref<FormInst | null>(null)
const usernameInputRef = ref<InputInst | null>(null)
const passwordInputRef = ref<InputInst | null>(null)
const confirmPasswordInputRef = ref<InputInst | null>(null)
const activationCodeInputRef = ref<InputInst | null>(null)
const loading = ref(false)
const currentStep = ref(1)

const roles: RoleOption[] = [
  { value: 'student', label: '学生', icon: 'Reading' },
  { value: 'teacher', label: '教师', icon: 'School' }
]

const form = reactive<RegisterForm>({
  username: '',
  email: '',
  password: '',
  confirmPassword: '',
  role: 'student',
  activationCode: ''
})

const needActivationCode = computed(() => form.role === 'teacher')
const selectedRoleLabel = computed(() => roles.find(role => role.value === form.role)?.label ?? '学生')
const maskedActivationCode = computed(() => form.activationCode ? `${form.activationCode.slice(0, 3)}***` : '未填写')
const stepFields = computed(() => {
  if (currentStep.value === 1) return ['username', 'email', 'password', 'confirmPassword']
  if (currentStep.value === 2) return needActivationCode.value ? ['role', 'activationCode'] : ['role']
  return ['username', 'password', 'confirmPassword', 'role', ...(needActivationCode.value ? ['activationCode'] : [])]
})

/**
 * 校验密码强度。
 *
 * :param _rule: Naive 表单规则。
 * :param value: 密码值。
 * :returns: 校验结果。
 */
function validatePassword(_rule: FormItemRule, value: string): true | Error {
  if (!value) return new Error('请输入密码')
  if (value.length < 8) return new Error('密码长度至少 8 位')
  if (!/[A-Z]/.test(value)) return new Error('密码必须包含大写字母')
  if (!/[0-9]/.test(value)) return new Error('密码必须包含数字')
  return true
}

/**
 * 校验确认密码。
 *
 * :param _rule: Naive 表单规则。
 * :param value: 确认密码值。
 * :returns: 校验结果。
 */
function validateConfirmPassword(_rule: FormItemRule, value: string): true | Error {
  if (!value) return new Error('请确认密码')
  if (value !== form.password) return new Error('两次输入的密码不一致')
  return true
}

/**
 * 校验激活码。
 *
 * :param _rule: Naive 表单规则。
 * :param value: 激活码。
 * :returns: 校验结果。
 */
function validateActivationCode(_rule: FormItemRule, value: string): true | Error {
  if (needActivationCode.value && !value.trim()) {
    return new Error('教师注册需要激活码')
  }
  return true
}

const rules: FormRules = {
  username: [
    { required: true, message: '请输入用户名', trigger: ['input', 'blur'] },
    { min: 3, max: 50, message: '用户名长度为 3-50 个字符', trigger: ['input', 'blur'] }
  ],
  email: [
    { type: 'email', message: '请输入正确的邮箱格式', trigger: ['input', 'blur'] }
  ],
  password: [
    { required: true, validator: validatePassword, trigger: ['input', 'blur'] }
  ],
  confirmPassword: [
    { required: true, validator: validateConfirmPassword, trigger: ['input', 'blur'] }
  ],
  role: [
    { required: true, message: '请选择身份', trigger: ['change'] }
  ],
  activationCode: [
    { validator: validateActivationCode, trigger: ['input', 'blur'] }
  ]
}

/**
 * 选择注册角色。
 *
 * :param role: 注册角色。
 * :returns: 无返回值。
 */
function selectRole(role: RegisterRole): void {
  form.role = role
  if (role === 'student') {
    form.activationCode = ''
  }
  formRef.value?.restoreValidation()
  if (role === 'teacher') {
    void nextTick(() => activationCodeInputRef.value?.focus())
  }
}

/**
 * 执行表单校验。
 *
 * :returns: 表单是否有效。
 */
async function validateForm(): Promise<boolean> {
  try {
    await formRef.value?.validate(undefined, rule => stepFields.value.includes(String(rule?.key ?? '')))
    return true
  } catch {
    focusFirstInvalidRegisterField()
    return false
  }
}

/**
 * 聚焦当前步骤中最可能需要修正的字段。
 *
 * :returns: 无返回值。
 */
function focusFirstInvalidRegisterField(): void {
  void nextTick(() => {
    if (currentStep.value === 1) {
      if (!form.username.trim()) {
        usernameInputRef.value?.focus()
        return
      }
      if (!form.password) {
        passwordInputRef.value?.focus()
        return
      }
      confirmPasswordInputRef.value?.focus()
      return
    }

    if (currentStep.value === 2 && needActivationCode.value) {
      activationCodeInputRef.value?.focus()
    }
  })
}

/**
 * 进入下一步。
 *
 * :returns: 无返回值。
 */
async function goNextStep(): Promise<void> {
  const valid = await validateForm()
  if (!valid) return
  currentStep.value = Math.min(currentStep.value + 1, 3)
  focusCurrentStep()
}

/**
 * 返回上一步。
 *
 * :returns: 无返回值。
 */
function goPreviousStep(): void {
  currentStep.value = Math.max(currentStep.value - 1, 1)
  focusCurrentStep()
}

/**
 * 聚焦当前步骤首要输入。
 *
 * :returns: 无返回值。
 */
function focusCurrentStep(): void {
  void nextTick(() => {
    if (currentStep.value === 1) {
      usernameInputRef.value?.focus()
      return
    }
    if (currentStep.value === 2 && needActivationCode.value) {
      activationCodeInputRef.value?.focus()
    }
  })
}

/**
 * 构造注册 payload。
 *
 * :returns: 后端注册 payload。
 */
function buildRegisterPayload(): RegisterPayload {
  const payload: RegisterPayload = {
    username: form.username.trim(),
    password: form.password,
    role: form.role
  }
  if (form.email.trim()) {
    payload.email = form.email.trim()
  }
  if (needActivationCode.value) {
    payload.activation_code = form.activationCode.trim()
  }
  return payload
}

/**
 * 跳转到注册后的目标页面。
 *
 * :returns: 无返回值。
 */
async function redirectAfterRegister(): Promise<void> {
  if (userStore.isAdmin) {
    await router.push({ name: 'AdminDashboard' })
  } else if (userStore.isTeacher) {
    await router.push({ name: 'TeacherDashboard' })
  } else if (userStore.isStudent) {
    await router.push({ name: 'StudentDashboard' })
  } else {
    await router.push('/')
  }
}

/**
 * 处理注册。
 *
 * :returns: 无返回值。
 */
async function handleRegister(): Promise<void> {
  if (loading.value) return

  currentStep.value = 3
  const valid = await validateForm()
  if (!valid) return

  loading.value = true
  try {
    await userStore.register(buildRegisterPayload())
    showSuccess('注册成功，欢迎加入！')
    await redirectAfterRegister()
  } catch (error) {
    console.error('注册失败:', error)
    showError(getAuthErrorMessage(error, '注册失败，请稍后重试'))
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  void nextTick(() => usernameInputRef.value?.focus())
})
</script>

<style scoped>
.register-view {
  width: 100%;
}

.form-title {
  font-size: 28px;
  font-weight: 700;
  color: var(--text-primary);
  margin: 0 0 8px;
}

.form-desc {
  font-size: 14px;
  color: var(--text-secondary);
  margin: 0 0 24px;
}

.register-steps {
  margin-bottom: 24px;
}

.register-form {
  width: 100%;
}

.register-step-panel {
  min-height: 296px;
}

.register-form :deep(.n-input) {
  border-radius: var(--radius-medium);
  box-shadow: var(--shadow-light);
  transition: box-shadow 0.3s ease;
}

.register-form :deep(.n-input:hover) {
  box-shadow: 0 4px 12px var(--accent-color);
}

.register-form :deep(.n-input.n-input--focus) {
  box-shadow: 0 4px 16px var(--accent-color);
}

.role-selector {
  width: 100%;
  display: flex;
  gap: 16px;
}

.role-card {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 16px;
  border: 2px solid var(--border-light);
  border-radius: var(--radius-medium);
  background: var(--bg-elevated);
  cursor: pointer;
  transition: all 0.3s ease;
  font: inherit;
}

.role-card:hover {
  border-color: var(--primary-color);
  background: var(--bg-hover);
}

.role-card.active {
  border-color: var(--primary-color);
  background: var(--accent-color);
  box-shadow: 0 10px 18px var(--accent-color);
}

.role-icon {
  font-size: 28px;
  color: var(--text-secondary);
  margin-bottom: 8px;
  transition: color 0.3s;
}

.role-card.active .role-icon {
  color: var(--primary-color);
}

.role-label {
  font-size: 14px;
  color: var(--text-secondary);
  font-weight: 500;
}

.role-card.active .role-label {
  color: var(--primary-color);
}

.activation-hint {
  margin-bottom: 18px;
}

.register-summary {
  display: grid;
  gap: 12px;
  padding: 16px;
  border: 1px solid var(--border-light);
  border-radius: var(--radius-medium);
  background: var(--bg-soft);
}

.summary-row {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  font-size: 14px;
  color: var(--text-secondary);
}

.summary-row strong {
  color: var(--text-primary);
  text-align: right;
  word-break: break-all;
}

.step-actions {
  width: 100%;
  display: flex;
  gap: 12px;
}

.submit-btn {
  flex: 1;
  height: 46px;
  font-size: 16px;
  font-weight: 700;
  border-radius: 14px;
  box-shadow: 0 10px 20px var(--accent-color);
  transition: all 0.3s ease;
}

.step-actions > .n-button:not(.submit-btn) {
  flex: 0 0 112px;
  height: 46px;
}

.submit-btn:hover {
  transform: translateY(-1px);
  box-shadow: 0 14px 24px var(--accent-color);
}

.submit-btn:active {
  transform: translateY(0);
}

.form-footer {
  text-align: center;
  font-size: 14px;
  color: var(--text-secondary);
  margin-top: 16px;
}

.login-link {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 34px;
  margin-left: 10px;
  padding: 0 14px;
  border-radius: var(--radius-round);
  border: 1px solid var(--border-light);
  background: var(--accent-color);
  color: var(--primary-color);
  text-decoration: none;
  font-weight: 600;
  transition: all 0.3s ease;
}

.login-link:hover {
  background: var(--bg-hover);
  border-color: var(--border-color);
}

@media (max-width: 480px) {
  .role-selector,
  .step-actions {
    flex-direction: column;
  }

  .step-actions > .n-button:not(.submit-btn) {
    flex-basis: auto;
  }
}
</style>
