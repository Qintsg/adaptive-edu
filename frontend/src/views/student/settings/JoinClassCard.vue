<template>
  <n-card class="settings-card" shadow="hover">
    <template #header>
      <span>加入班级</span>
    </template>

    <n-form :model="joinClassForm" label-placement="left" label-width="100" class="settings-form" @submit.prevent="joinClassByInvitation">
      <n-form-item label="邀请码">
        <n-input
          v-model:value="joinClassForm.invitationCode"
          placeholder="请输入班级邀请码"
          clearable
          maxlength="20"
          @keyup.enter="joinClassByInvitation"
        />
      </n-form-item>

      <n-form-item>
        <n-button
          type="primary"
          :loading="joiningClass"
          :disabled="!normalizeText(joinClassForm.invitationCode)"
          @click="joinClassByInvitation"
        >
          加入班级
        </n-button>
      </n-form-item>
    </n-form>
  </n-card>
</template>

<script setup lang="ts">
/**
 * 学生设置页的班级邀请码加入卡片。
 *
 * :Project: adaptive-edu
 * :File: JoinClassCard.vue
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import { reactive, ref } from 'vue'

import { joinClass as apiJoinClass } from '@/api/student/class'
import { useCourseStore } from '@/stores/course'
import { useUserStore } from '@/stores/user'
import { appMessage } from '@/utils/feedback'
import { asRecord, normalizeText } from '../studentViewUtils'

const courseStore = useCourseStore()
const userStore = useUserStore()
const joiningClass = ref(false)
const joinClassForm = reactive({
  invitationCode: ''
})

/**
 * 刷新学生学习上下文。
 *
 * :returns: 无返回值。
 */
async function refreshLearningContext(): Promise<void> {
  courseStore.invalidateCoursesCache()
  await Promise.allSettled([
    userStore.fetchUserInfo(),
    courseStore.fetchCourses()
  ])
}

/**
 * 按邀请码加入班级。
 *
 * :returns: 无返回值。
 */
async function joinClassByInvitation(): Promise<void> {
  const invitationCode = normalizeText(joinClassForm.invitationCode)
  if (!invitationCode) {
    appMessage.warning('请输入班级邀请码')
    return
  }

  joiningClass.value = true
  try {
    const joinedClass = asRecord(await apiJoinClass({ code: invitationCode }))
    const joinedClassName = normalizeText(joinedClass.class_name ?? joinedClass.name)
    joinClassForm.invitationCode = ''
    await refreshLearningContext()
    appMessage.success(joinedClassName ? `已加入${joinedClassName}` : '加入班级成功')
  } catch (error) {
    console.error('加入班级失败:', error)
    const payload = asRecord(error)
    if (!payload.handledByInterceptor) {
      appMessage.error(normalizeText(payload.message) || '加入失败，请检查邀请码是否正确')
    }
  } finally {
    joiningClass.value = false
  }
}
</script>

<style scoped>
.settings-card {
  margin-bottom: 20px;
}

.settings-form {
  max-width: 500px;
}
</style>
