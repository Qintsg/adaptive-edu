<template>
  <div class="login-view">
    <h2 class="form-title">欢迎回来</h2>
    <p class="form-desc">登录您的账号，开启个性化学习之旅</p>

    <n-form ref="formRef" :model="form" :rules="rules" class="login-form" @submit.prevent="handleLogin">
      <n-form-item path="username">
        <n-input
          ref="usernameInputRef"
          v-model:value="form.username"
          placeholder="请输入用户名"
          size="large"
          clearable
          @keyup.enter="handleLogin"
        >
          <template #prefix>
            <AppIcon name="User" />
          </template>
        </n-input>
      </n-form-item>

      <n-form-item path="password">
        <n-input
          ref="passwordInputRef"
          v-model:value="form.password"
          type="password"
          placeholder="请输入密码"
          size="large"
          show-password-on="click"
          @keyup.enter="handleLogin"
        >
          <template #prefix>
            <AppIcon name="Lock" />
          </template>
        </n-input>
      </n-form-item>

      <n-form-item>
        <div class="form-options">
          <n-checkbox v-model:checked="rememberMe">记住我</n-checkbox>
          <n-checkbox v-model:checked="rememberAccount">记住账号</n-checkbox>
          <button type="button" class="forgot-link" @click="showForgotPasswordHint">忘记密码？</button>
        </div>
      </n-form-item>

      <n-form-item>
        <n-button type="primary" size="large" class="submit-btn" :loading="loading" @click="handleLogin">
          {{ loading ? '登录中...' : '登 录' }}
        </n-button>
      </n-form-item>

      <div class="form-footer">
        <span>还没有账号？</span>
        <router-link to="/register" class="register-link">立即注册</router-link>
      </div>
    </n-form>
  </div>
</template>

<script setup lang="ts">
/**
 * 登录视图。
 *
 * :Project: adaptive-edu
 * :File: LoginView.vue
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import { nextTick, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  NButton,
  NCheckbox,
  NForm,
  NFormItem,
  NInput,
  type FormInst,
  type FormRules,
  type InputInst
} from 'naive-ui'

import { isApiErrorHandled } from '@/api'
import AppIcon from '@/components/common/AppIcon.vue'
import { useUserStore } from '@/stores/user'
import { showError, showInfo, showSuccess } from '@/utils/feedback'
import { getAuthErrorMessage } from './authMessages'

interface LoginForm {
  username: string
  password: string
}

const router = useRouter()
const route = useRoute()
const userStore = useUserStore()

const formRef = ref<FormInst | null>(null)
const usernameInputRef = ref<InputInst | null>(null)
const passwordInputRef = ref<InputInst | null>(null)
const loading = ref(false)
const rememberMe = ref(false)
const rememberAccount = ref(false)
const form = reactive<LoginForm>({
  username: '',
  password: ''
})

const REMEMBERED_ACCOUNT_KEY = 'adaptive-edu-login-account'

const rules: FormRules = {
  username: [
    { required: true, message: '请输入用户名', trigger: ['input', 'blur'] },
    { min: 3, max: 50, message: '用户名长度为 3-50 个字符', trigger: ['input', 'blur'] }
  ],
  password: [
    { required: true, message: '请输入密码', trigger: ['input', 'blur'] },
    { min: 8, message: '密码长度不能少于 8 位', trigger: ['input', 'blur'] }
  ]
}

/**
 * 执行表单校验。
 *
 * :returns: 表单是否有效。
 */
async function validateForm(): Promise<boolean> {
  try {
    await formRef.value?.validate()
    return true
  } catch {
    focusFirstInvalidLoginField()
    return false
  }
}

/**
 * 聚焦第一个未通过校验的登录字段。
 *
 * :returns: 无返回值。
 */
function focusFirstInvalidLoginField(): void {
  void nextTick(() => {
    if (!form.username.trim()) {
      usernameInputRef.value?.focus()
      return
    }
    passwordInputRef.value?.focus()
  })
}

/**
 * 展示忘记密码提示。
 *
 * :returns: 无返回值。
 */
function showForgotPasswordHint(): void {
  showInfo('请联系管理员重置密码')
}

/**
 * 跳转到登录后的目标页面。
 *
 * :returns: 无返回值。
 */
async function redirectAfterLogin(): Promise<void> {
  const redirect = route.query.redirect
  if (redirect && typeof redirect === 'string') {
    await router.push(redirect)
  } else if (userStore.isAdmin) {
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
 * 处理登录。
 *
 * :returns: 无返回值。
 */
async function handleLogin(): Promise<void> {
  if (loading.value) return

  const valid = await validateForm()
  if (!valid) return

  loading.value = true
  try {
    await userStore.login({ ...form, rememberMe: rememberMe.value })
    persistRememberedAccount()
    showSuccess('登录成功，欢迎回来！')
    await redirectAfterLogin()
  } catch (error) {
    console.error('登录失败:', error)
    form.password = ''
    void nextTick(() => passwordInputRef.value?.focus())
    if (!isApiErrorHandled(error)) {
      showError(getAuthErrorMessage(error, '登录失败，请检查用户名和密码'))
    }
  } finally {
    loading.value = false
  }
}

/**
 * 按用户选择保存或清理账号名。
 *
 * :returns: 无返回值。
 */
function persistRememberedAccount(): void {
  if (rememberAccount.value) {
    localStorage.setItem(REMEMBERED_ACCOUNT_KEY, form.username.trim())
    return
  }
  localStorage.removeItem(REMEMBERED_ACCOUNT_KEY)
}

onMounted(() => {
  const rememberedAccount = localStorage.getItem(REMEMBERED_ACCOUNT_KEY) || ''
  if (rememberedAccount) {
    form.username = rememberedAccount
    rememberAccount.value = true
    void nextTick(() => passwordInputRef.value?.focus())
    return
  }
  void nextTick(() => usernameInputRef.value?.focus())
})
</script>

<style scoped>
.login-view {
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
  margin: 0 0 32px;
}

.login-form :deep(.n-input) {
  border-radius: var(--radius-medium);
  box-shadow: var(--shadow-light);
  transition: box-shadow 0.3s ease;
}

.login-form :deep(.n-input:hover) {
  box-shadow: 0 2px 8px var(--accent-color);
}

.login-form :deep(.n-input.n-input--focus) {
  box-shadow: 0 2px 12px var(--accent-color);
}

.form-options {
  width: 100%;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.forgot-link {
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--primary-color);
  font: inherit;
  font-size: 14px;
  cursor: pointer;
  transition: color 0.3s;
}

.forgot-link:hover {
  color: var(--primary-dark);
}

.submit-btn {
  width: 100%;
  height: 46px;
  font-size: 16px;
  font-weight: 700;
  border-radius: 14px;
  box-shadow: 0 10px 20px var(--accent-color);
  transition: all 0.3s ease;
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

.register-link {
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

.register-link:hover {
  background: var(--bg-hover);
  border-color: var(--border-color);
}
</style>
