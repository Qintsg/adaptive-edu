<template>
  <div class="settings-view">
    <n-card class="page-header" shadow="never">
      <h2>个人设置</h2>
    </n-card>

    <n-card shadow="hover" class="settings-card">
      <n-tabs v-model:value="activeTab" type="line">
        <n-tab-pane label="基本信息" name="info">
          <n-form ref="accountFormRef" :model="accountForm" label-placement="left" label-width="100">
            <n-form-item label="用户名">
              <n-input v-model:value="accountForm.username" disabled />
            </n-form-item>
            <n-form-item label="姓名">
              <n-input v-model:value="accountForm.displayName" placeholder="请输入姓名" />
            </n-form-item>
            <n-form-item label="邮箱">
              <n-input v-model:value="accountForm.email" placeholder="请输入邮箱" />
            </n-form-item>
            <n-form-item label="手机号">
              <n-input v-model:value="accountForm.phone" placeholder="请输入手机号" />
            </n-form-item>
            <n-form-item>
              <n-button type="primary" :loading="saveLoading" @click="saveInfo">保存修改</n-button>
            </n-form-item>
          </n-form>
        </n-tab-pane>

        <n-tab-pane label="课程配置" name="course">
          <n-alert v-if="!selectedCourseId" type="info" :closable="false" class="course-alert">
            请先在顶部选择一门课程以配置其参数
          </n-alert>
          <n-spin v-else :show="configLoading">
            <n-form :model="courseConfigForm" label-placement="left" label-width="140" class="settings-form">
              <n-divider content-position="left">作业设置</n-divider>
              <n-form-item label="作业及格分">
                <n-input-number v-model:value="courseConfigForm.exam_pass_score" :min="0" :max="100" :step="5" />
              </n-form-item>
              <n-form-item label="作答时长(分钟)">
                <n-input-number v-model:value="courseConfigForm.exam_duration" :min="5" :max="300" :step="5" />
              </n-form-item>
              <n-form-item label="允许重做">
                <n-switch v-model:value="courseConfigForm.allow_retake" />
              </n-form-item>
              <n-form-item v-if="courseConfigForm.allow_retake" label="最大重做次数">
                <n-input-number v-model:value="courseConfigForm.max_retake_times" :min="1" :max="10" />
              </n-form-item>
              <n-form-item label="提交后显示答案">
                <n-switch v-model:value="courseConfigForm.show_answer_after_exam" />
              </n-form-item>

              <n-divider content-position="left">课程管理</n-divider>
              <n-form-item label="资源审核">
                <n-space align="center">
                  <n-switch v-model:value="courseConfigForm.resource_approval" />
                  <n-text depth="3">开启后学生上传资源需审核</n-text>
                </n-space>
              </n-form-item>
              <n-form-item label="自动发布作业">
                <n-switch v-model:value="courseConfigForm.auto_publish_exam" />
              </n-form-item>
              <n-form-item label="允许迟交">
                <n-switch v-model:value="courseConfigForm.allow_late_submission" />
              </n-form-item>
              <n-form-item label="初始评测题数">
                <n-input-number v-model:value="courseConfigForm.initial_assessment_count" :min="5" :max="50" :step="5" />
              </n-form-item>

              <n-form-item>
                <n-button type="primary" :loading="configSaving" @click="saveCourseConfig">保存配置</n-button>
              </n-form-item>
            </n-form>
          </n-spin>
        </n-tab-pane>

        <n-tab-pane label="修改密码" name="password">
          <n-form :model="passwordForm" :rules="passwordRules" label-placement="left" label-width="100" class="settings-form">
            <n-form-item label="当前密码" path="oldPassword">
              <n-input
                v-model:value="passwordForm.oldPassword"
                type="password"
                placeholder="请输入当前密码"
                show-password-on="click"
              />
            </n-form-item>
            <n-form-item label="新密码" path="newPassword">
              <n-input
                v-model:value="passwordForm.newPassword"
                type="password"
                placeholder="请输入新密码（至少8位）"
                show-password-on="click"
              />
            </n-form-item>
            <n-form-item label="确认密码" path="confirmPassword">
              <n-input
                v-model:value="passwordForm.confirmPassword"
                type="password"
                placeholder="请再次输入新密码"
                show-password-on="click"
              />
            </n-form-item>
            <n-form-item>
              <n-button type="primary" :loading="passwordLoading" @click="changePassword">修改密码</n-button>
            </n-form-item>
          </n-form>
        </n-tab-pane>
      </n-tabs>
    </n-card>
  </div>
</template>

<script setup lang="ts">
/**
 * 教师端个人设置视图。
 *
 * :Project: adaptive-edu
 * :File: SettingsView.vue
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import { onMounted, reactive, ref, watch } from 'vue'
import type { FormRules } from 'naive-ui'

import { getUserInfo, updateUserInfo, changePassword as apiChangePassword } from '@/api/auth'
import { getCourseSettings, updateCourseSettings } from '@/api/teacher/settings'
import { useCourseStore } from '@/stores/course'
import { appMessage } from '@/utils/feedback'
import { asRecord, normalizeIdentifier, normalizeText, type Identifier } from './teacherViewUtils'

interface AccountForm {
  username: string
  displayName: string
  email: string
  phone: string
}

interface CourseConfigForm extends Record<string, unknown> {
  exam_pass_score: number
  exam_duration: number
  allow_retake: boolean
  max_retake_times: number
  resource_approval: boolean
  auto_publish_exam: boolean
  show_answer_after_exam: boolean
  allow_late_submission: boolean
  initial_assessment_count: number
}

interface PasswordForm {
  oldPassword: string
  newPassword: string
  confirmPassword: string
}

const courseStore = useCourseStore()
const activeTab = ref('info')
const saveLoading = ref(false)
const passwordLoading = ref(false)
const configLoading = ref(false)
const configSaving = ref(false)
const selectedCourseId = ref<Identifier | null>(normalizeIdentifier(courseStore.courseId))
const accountForm = reactive<AccountForm>(buildDefaultAccountForm())
const courseConfigForm = reactive<CourseConfigForm>(buildDefaultCourseConfigForm())
const passwordForm = reactive<PasswordForm>({ oldPassword: '', newPassword: '', confirmPassword: '' })

const passwordRules: FormRules = {
  oldPassword: { required: true, message: '请输入当前密码', trigger: ['input', 'blur'] },
  newPassword: {
    required: true,
    validator: (_rule, value: string) => value.length >= 8 || new Error('新密码至少需要8位'),
    trigger: ['input', 'blur']
  },
  confirmPassword: {
    required: true,
    validator: (_rule, value: string) => value === passwordForm.newPassword || new Error('两次输入的密码不一致'),
    trigger: ['input', 'blur']
  }
}

/**
 * 构造默认账户表单。
 *
 * :returns: 默认账户表单。
 */
function buildDefaultAccountForm(): AccountForm {
  return { username: '', displayName: '', email: '', phone: '' }
}

/**
 * 构造默认课程配置表单。
 *
 * :returns: 默认课程配置。
 */
function buildDefaultCourseConfigForm(): CourseConfigForm {
  return {
    exam_pass_score: 60,
    exam_duration: 60,
    allow_retake: true,
    max_retake_times: 3,
    resource_approval: false,
    auto_publish_exam: false,
    show_answer_after_exam: true,
    allow_late_submission: false,
    initial_assessment_count: 10
  }
}

/**
 * 将用户信息响应收敛为设置页模型。
 *
 * :param value: 用户信息响应。
 * :returns: 账户表单。
 */
function normalizeUserInfoPayload(value: unknown): AccountForm {
  const payload = asRecord(value)
  return {
    username: normalizeText(payload.username),
    displayName: normalizeText(payload.real_name ?? payload.name),
    email: normalizeText(payload.email),
    phone: normalizeText(payload.phone)
  }
}

/**
 * 加载用户信息。
 *
 * :returns: 无返回值。
 */
async function loadUserInfo(): Promise<void> {
  try {
    Object.assign(accountForm, normalizeUserInfoPayload(await getUserInfo()))
  } catch (error) {
    console.error('获取用户信息失败:', error)
  }
}

/**
 * 加载课程配置。
 *
 * :returns: 无返回值。
 */
async function loadCourseConfig(): Promise<void> {
  if (!selectedCourseId.value) return
  configLoading.value = true
  try {
    const payload = await getCourseSettings(selectedCourseId.value)
    Object.keys(courseConfigForm).forEach(key => {
      if (payload[key] !== undefined) courseConfigForm[key] = payload[key]
    })
  } catch (error) {
    console.error('加载课程配置失败:', error)
  } finally {
    configLoading.value = false
  }
}

/**
 * 保存课程配置。
 *
 * :returns: 无返回值。
 */
async function saveCourseConfig(): Promise<void> {
  if (!selectedCourseId.value) return
  configSaving.value = true
  try {
    await updateCourseSettings(selectedCourseId.value, { ...courseConfigForm })
    appMessage.success('课程配置保存成功')
  } catch (error) {
    console.error('保存课程配置失败:', error)
    appMessage.error('保存失败')
  } finally {
    configSaving.value = false
  }
}

/**
 * 保存基本信息。
 *
 * :returns: 无返回值。
 */
async function saveInfo(): Promise<void> {
  saveLoading.value = true
  try {
    await updateUserInfo({
      real_name: accountForm.displayName,
      email: accountForm.email,
      phone: accountForm.phone
    })
    appMessage.success('信息保存成功')
  } catch (error) {
    console.error('保存信息失败:', error)
    appMessage.error('保存失败')
  } finally {
    saveLoading.value = false
  }
}

/**
 * 修改密码。
 *
 * :returns: 无返回值。
 */
async function changePassword(): Promise<void> {
  if (!passwordForm.oldPassword) {
    appMessage.warning('请输入当前密码')
    return
  }
  if (passwordForm.newPassword.length < 8) {
    appMessage.warning('新密码至少需要8位')
    return
  }
  if (passwordForm.newPassword !== passwordForm.confirmPassword) {
    appMessage.warning('两次输入的密码不一致')
    return
  }

  passwordLoading.value = true
  try {
    await apiChangePassword({
      old_password: passwordForm.oldPassword,
      new_password: passwordForm.newPassword
    })
    appMessage.success('密码修改成功')
    passwordForm.oldPassword = ''
    passwordForm.newPassword = ''
    passwordForm.confirmPassword = ''
  } catch (error) {
    console.error('修改密码失败:', error)
    appMessage.error('密码修改失败')
  } finally {
    passwordLoading.value = false
  }
}

watch(() => courseStore.courseId, newValue => {
  selectedCourseId.value = normalizeIdentifier(newValue)
  if (selectedCourseId.value && activeTab.value === 'course') {
    void loadCourseConfig()
  }
})

watch(activeTab, tab => {
  if (tab === 'course' && selectedCourseId.value) {
    void loadCourseConfig()
  }
})

onMounted(() => {
  void loadUserInfo()
})
</script>

<style scoped>
.settings-view {
  padding: 20px;
}

.page-header {
  margin-bottom: 20px;
}

.page-header h2 {
  margin: 0;
  font-size: 20px;
  font-weight: 600;
}

.settings-card {
  max-width: 740px;
}

.settings-form {
  padding: 20px 0;
}

.course-alert {
  margin-bottom: 16px;
}
</style>
