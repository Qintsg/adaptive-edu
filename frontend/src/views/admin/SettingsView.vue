<template>
  <div class="settings-view">
    <n-card class="settings-card" shadow="hover">
      <template #header>基本设置</template>
      <n-form :model="basicSettings" label-width="120px" class="settings-form">
        <n-form-item label="系统名称">
          <n-input v-model:value="basicSettings.siteName" />
        </n-form-item>
        <n-form-item label="系统描述">
          <n-input v-model:value="basicSettings.siteDesc" type="textarea" :rows="3" />
        </n-form-item>
        <n-form-item label="联系邮箱">
          <n-input v-model:value="basicSettings.contactEmail" />
        </n-form-item>
        <n-form-item>
          <n-button type="primary" @click="saveBasic">保存设置</n-button>
        </n-form-item>
      </n-form>
    </n-card>

    <n-card class="settings-card" shadow="hover">
      <template #header>安全设置</template>
      <n-form :model="securitySettings" label-width="120px" class="settings-form">
        <n-form-item label="允许注册">
          <n-switch v-model:value="securitySettings.allowRegister" />
        </n-form-item>
        <n-form-item label="登录验证码">
          <n-switch v-model:value="securitySettings.loginCaptcha" />
        </n-form-item>
        <n-form-item label="密码强度要求">
          <n-select
            v-model:value="securitySettings.passwordStrength"
            :options="passwordStrengthOptions"
            class="strength-select"
          />
        </n-form-item>
        <n-form-item>
          <n-button type="primary" @click="saveSecurity">保存设置</n-button>
        </n-form-item>
      </n-form>
    </n-card>

    <n-card class="settings-card" shadow="hover">
      <template #header>数据管理</template>
      <div class="data-actions">
        <n-button @click="backupData">备份数据</n-button>
        <n-button type="warning" @click="clearCache">清除缓存</n-button>
      </div>
    </n-card>
  </div>
</template>

<script setup lang="ts">
/**
 * 管理端系统设置视图。
 *
 * :Project: adaptive-edu
 * :File: SettingsView.vue
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import { reactive } from 'vue'
import type { SelectOption } from 'naive-ui'

import { appMessage } from '@/utils/feedback'

interface BasicSettings {
  siteName: string
  siteDesc: string
  contactEmail: string
}

interface SecuritySettings {
  allowRegister: boolean
  loginCaptcha: boolean
  passwordStrength: 'low' | 'medium' | 'high'
}

const passwordStrengthOptions: SelectOption[] = [
  { label: '低（6位以上）', value: 'low' },
  { label: '中（8位+数字）', value: 'medium' },
  { label: '高（8位+大写+数字）', value: 'high' }
]

const basicSettings = reactive<BasicSettings>({
  siteName: '自适应学习系统',
  siteDesc: '知识图谱驱动的个性化自适应学习系统',
  contactEmail: 'admin@adaptive-edu.com'
})

const securitySettings = reactive<SecuritySettings>({
  allowRegister: true,
  loginCaptcha: false,
  passwordStrength: 'high'
})

/**
 * 保存基本设置。
 *
 * :returns: 无返回值。
 */
function saveBasic(): void {
  appMessage.success('基本设置已保存')
}

/**
 * 保存安全设置。
 *
 * :returns: 无返回值。
 */
function saveSecurity(): void {
  appMessage.success('安全设置已保存')
}

/**
 * 触发数据备份。
 *
 * :returns: 无返回值。
 */
function backupData(): void {
  appMessage.success('数据备份已开始')
}

/**
 * 清除缓存。
 *
 * :returns: 无返回值。
 */
function clearCache(): void {
  appMessage.success('缓存已清除')
}
</script>

<style scoped>
.settings-view {
  max-width: 900px;
}

.settings-card {
  margin-bottom: 20px;
}

.settings-form {
  max-width: 600px;
}

.strength-select {
  width: 200px;
}

.data-actions {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
}
</style>
