<template>
  <div class="settings-view">
    <n-spin :show="loading">
      <div class="settings-stack">
        <n-card class="settings-card" shadow="hover">
          <template #header>
            <span>个人信息</span>
          </template>

          <n-form :model="accountForm" label-placement="left" label-width="100" class="settings-form">
            <n-form-item label="头像">
              <div class="avatar-field">
                <n-avatar :size="64" :src="avatarUrl" class="user-avatar">
                  {{ accountForm.username?.charAt(0)?.toUpperCase() }}
                </n-avatar>
                <input
                  ref="avatarInput"
                  type="file"
                  accept="image/*"
                  class="avatar-file-input"
                  @change="handleAvatarChange"
                />
                <n-button size="small" class="avatar-trigger-button" @click="triggerAvatarPicker">更换头像</n-button>
              </div>
            </n-form-item>

            <n-form-item label="用户名">
              <n-input v-model:value="accountForm.username" placeholder="支持中文、英文、数字和下划线">
                <template #suffix>
                  <n-tooltip content="用户名仅支持中文、英文、数字和下划线" placement="top">
                    <n-icon>
                      <InfoFilled />
                    </n-icon>
                  </n-tooltip>
                </template>
              </n-input>
            </n-form-item>

            <n-form-item label="真实姓名">
              <n-input v-model:value="accountForm.realName" placeholder="请输入真实姓名" />
            </n-form-item>

            <n-form-item label="学号/工号">
              <n-input v-model:value="accountForm.studentId" placeholder="请输入学号或工号" />
            </n-form-item>

            <n-form-item label="邮箱">
              <n-input v-model:value="accountForm.email" placeholder="请输入邮箱" />
            </n-form-item>

            <n-form-item label="手机号">
              <n-input v-model:value="accountForm.phone" placeholder="请输入手机号" />
            </n-form-item>

            <n-form-item>
              <n-button type="primary" :loading="loading" @click="saveUserInfo">保存修改</n-button>
            </n-form-item>
          </n-form>
        </n-card>

        <JoinClassCard />

        <n-card class="settings-card" shadow="hover">
          <template #header>
            <span>学习偏好</span>
          </template>

          <n-form :model="preferenceForm" label-placement="left" label-width="120" class="settings-form">
            <n-form-item label="偏好资源">
              <n-select v-model:value="preferenceForm.preferredResource" :options="preferredResourceOptions" />
            </n-form-item>

            <n-form-item label="学习时段">
              <n-select v-model:value="preferenceForm.preferredStudyTime" :options="preferredStudyTimeOptions" />
            </n-form-item>

            <n-form-item label="学习节奏">
              <n-select v-model:value="preferenceForm.studyPace" :options="studyPaceOptions" />
            </n-form-item>

            <n-form-item label="学习风格">
              <n-select v-model:value="preferenceForm.learningStyle" :options="learningStyleOptions" />
            </n-form-item>

            <n-form-item label="每日学习时长">
              <n-select v-model:value="preferenceForm.studyDuration" :options="studyDurationOptions" />
            </n-form-item>

            <n-form-item label="复习频率">
              <n-select v-model:value="preferenceForm.reviewFrequency" :options="reviewFrequencyOptions" />
            </n-form-item>

            <n-form-item label="接受挑战">
              <n-select v-model:value="preferenceForm.acceptChallenge" :options="acceptChallengeOptions" />
            </n-form-item>

            <n-form-item label="每日目标(分钟)">
              <n-input-number
                v-model:value="preferenceForm.dailyGoalMinutes"
                :min="10"
                :max="480"
                :step="10"
                class="full-width"
              />
            </n-form-item>

            <n-form-item label="每周学习天数">
              <n-input-number
                v-model:value="preferenceForm.weeklyGoalDays"
                :min="1"
                :max="7"
                :step="1"
                class="full-width"
              />
            </n-form-item>

            <n-form-item>
              <n-button type="primary" @click="savePreferences">保存偏好</n-button>
            </n-form-item>
          </n-form>
        </n-card>

        <n-card class="settings-card" shadow="hover">
          <template #header>
            <span>修改密码</span>
          </template>

          <n-form :model="passwordForm" :rules="passwordRules" label-placement="left" label-width="100" class="settings-form">
            <n-form-item label="当前密码" path="oldPassword">
              <n-input v-model:value="passwordForm.oldPassword" type="password" show-password-on="click" />
            </n-form-item>

            <n-form-item label="新密码" path="newPassword">
              <n-input v-model:value="passwordForm.newPassword" type="password" show-password-on="click" />
            </n-form-item>

            <n-form-item label="确认密码" path="confirmPassword">
              <n-input v-model:value="passwordForm.confirmPassword" type="password" show-password-on="click" />
            </n-form-item>

            <n-form-item>
              <n-button type="primary" :loading="savingPassword" @click="changePassword">修改密码</n-button>
            </n-form-item>
          </n-form>
        </n-card>
      </div>
    </n-spin>
  </div>
</template>

<script setup lang="ts">
/**
 * 个人设置视图。
 *
 * :Project: adaptive-edu
 * :File: SettingsView.vue
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import { Info24Regular as InfoFilled } from '@vicons/fluent'

import JoinClassCard from './settings/JoinClassCard.vue'
import {
  acceptChallengeOptions,
  learningStyleOptions,
  preferredResourceOptions,
  preferredStudyTimeOptions,
  reviewFrequencyOptions,
  studyDurationOptions,
  studyPaceOptions,
  useSettingsView
} from './settings/useSettingsView'

const {
  accountForm,
  avatarInput,
  avatarUrl,
  changePassword,
  handleAvatarChange,
  loading,
  passwordForm,
  passwordRules,
  preferenceForm,
  savePreferences,
  saveUserInfo,
  savingPassword,
  triggerAvatarPicker
} = useSettingsView()
</script>

<style scoped>
.settings-view {
  max-width: 800px;
  margin: 0 auto;
}

.settings-stack {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.settings-form {
  max-width: 500px;
}

.avatar-field {
  display: flex;
  align-items: center;
}

.avatar-file-input {
  display: none;
}

.avatar-trigger-button {
  margin-left: 16px;
}

.user-avatar {
  background: var(--primary-color);
  color: #fff;
  font-size: 24px;
  font-weight: 600;
}

.full-width {
  width: 100%;
}
</style>
