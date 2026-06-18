/**
 * 学生个人设置页状态与表单动作。
 *
 * :Project: adaptive-edu
 * :File: useSettingsView.ts
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import { onMounted, reactive, ref } from 'vue'
import type { FormRules, SelectOption } from 'naive-ui'

import { toBackendAbsoluteUrl } from '@/api/backend'
import { changePassword as changePasswordApi, getUserInfo, updateUserInfo } from '@/api/auth'
import { getProfile, updateHabitPreference } from '@/api/student/profile'
import { useCourseStore } from '@/stores/course'
import { useUserStore } from '@/stores/user'
import { appMessage } from '@/utils/feedback'
import { asRecord, normalizeNumber, normalizeText } from '../studentViewUtils'

const MIN_PASSWORD_LENGTH = 8

export interface AccountForm {
  username: string
  realName: string
  studentId: string
  email: string
  phone: string
}

export interface PreferenceForm {
  preferredResource: string
  preferredStudyTime: string
  studyPace: string
  learningStyle: string
  studyDuration: string
  reviewFrequency: string
  acceptChallenge: string
  dailyGoalMinutes: number
  weeklyGoalDays: number
}

export interface PasswordForm {
  oldPassword: string
  newPassword: string
  confirmPassword: string
}

export const preferredResourceOptions: SelectOption[] = [
  { label: '视频', value: 'video' },
  { label: '文档', value: 'document' },
  { label: '练习', value: 'exercise' }
]

export const preferredStudyTimeOptions: SelectOption[] = [
  { label: '早上', value: 'morning' },
  { label: '下午', value: 'afternoon' },
  { label: '晚上', value: 'evening' }
]

export const studyPaceOptions: SelectOption[] = [
  { label: '慢节奏', value: 'slow' },
  { label: '适中', value: 'moderate' },
  { label: '快节奏', value: 'fast' },
  { label: '自适应', value: 'adaptive' }
]

export const learningStyleOptions: SelectOption[] = [
  { label: '视觉型', value: 'visual' },
  { label: '听觉型', value: 'auditory' },
  { label: '读写型', value: 'reading' },
  { label: '动手型', value: 'kinesthetic' }
]

export const studyDurationOptions: SelectOption[] = [
  { label: '30分钟以内', value: 'short' },
  { label: '30-60分钟', value: 'medium' },
  { label: '60分钟以上', value: 'long' }
]

export const reviewFrequencyOptions: SelectOption[] = [
  { label: '每天复习', value: 'daily' },
  { label: '每周复习', value: 'weekly' },
  { label: '按需复习', value: 'as_needed' }
]

export const acceptChallengeOptions: SelectOption[] = [
  { label: '喜欢挑战', value: 'yes' },
  { label: '适度挑战', value: 'moderate' },
  { label: '偏好简单', value: 'no' }
]

/**
 * 使用学生设置页状态。
 *
 * :returns: 设置页状态和动作。
 */
export function useSettingsView() {
  const userStore = useUserStore()
  const courseStore = useCourseStore()
  const loading = ref(false)
  const savingPassword = ref(false)
  const avatarInput = ref<HTMLInputElement | null>(null)
  const avatarUrl = ref('')
  const accountForm = reactive<AccountForm>(buildDefaultAccountForm())
  const preferenceForm = reactive<PreferenceForm>(buildDefaultPreferenceForm())
  const passwordForm = reactive<PasswordForm>({
    oldPassword: '',
    newPassword: '',
    confirmPassword: ''
  })

  const passwordRules: FormRules = {
    oldPassword: { required: true, message: '请输入当前密码', trigger: ['input', 'blur'] },
    newPassword: {
      required: true,
      validator: (_rule, value: string) => value.length >= MIN_PASSWORD_LENGTH || new Error(`新密码长度不能少于${MIN_PASSWORD_LENGTH}个字符`),
      trigger: ['input', 'blur']
    },
    confirmPassword: {
      required: true,
      validator: (_rule, value: string) => value === passwordForm.newPassword || new Error('两次输入的密码不一致'),
      trigger: ['input', 'blur']
    }
  }

  /**
   * 触发头像选择器。
   *
   * :returns: 无返回值。
   */
  function triggerAvatarPicker(): void {
    avatarInput.value?.click()
  }

  /**
   * 加载用户信息与学习偏好。
   *
   * :returns: 无返回值。
   */
  async function loadUserInfo(): Promise<void> {
    loading.value = true
    try {
      const userInfoPayload = normalizeUserInfoPayload(await getUserInfo())
      Object.assign(accountForm, {
        username: userInfoPayload.username,
        realName: userInfoPayload.realName,
        studentId: userInfoPayload.studentId,
        email: userInfoPayload.email,
        phone: userInfoPayload.phone
      })
      avatarUrl.value = userInfoPayload.avatarUrl

      if (courseStore.courseId) {
        const profilePayload = asRecord(await getProfile(courseStore.courseId))
        Object.assign(preferenceForm, normalizePreferencePayload(profilePayload.habit_preferences))
      }
    } catch (error) {
      console.error('获取用户信息失败:', error)
    } finally {
      loading.value = false
    }
  }

  /**
   * 保存用户信息。
   *
   * :returns: 无返回值。
   */
  async function saveUserInfo(): Promise<void> {
    if (accountForm.username && !/^[\w\u4e00-\u9fff]+$/.test(accountForm.username)) {
      appMessage.warning('用户名仅支持中文、英文、数字和下划线')
      return
    }
    try {
      await updateUserInfo({
        username: accountForm.username,
        real_name: accountForm.realName,
        student_id: accountForm.studentId,
        email: accountForm.email,
        phone: accountForm.phone
      })
      userStore.setUserInfo({ ...userStore.user, username: accountForm.username, real_name: accountForm.realName })
      appMessage.success('个人信息保存成功')
    } catch (error) {
      console.error('保存用户信息失败:', error)
      const payload = asRecord(error)
      appMessage.error(normalizeText(payload.detail ?? payload.message) || '保存失败，请重试')
    }
  }

  /**
   * 处理头像文件选择。
   *
   * :param event: 文件选择事件。
   * :returns: 无返回值。
   */
  async function handleAvatarChange(event: Event): Promise<void> {
    const selectedFile = (event.target as HTMLInputElement | null)?.files?.[0]
    if (!selectedFile) return

    if (!selectedFile.type.startsWith('image/')) {
      appMessage.warning('请选择图片文件')
      return
    }
    if (selectedFile.size > 2 * 1024 * 1024) {
      appMessage.warning('图片大小不能超过2MB')
      return
    }

    try {
      const formData = new FormData()
      formData.append('avatar', selectedFile)
      await updateUserInfo(formData, { headers: { 'Content-Type': 'multipart/form-data' } })

      const reader = new FileReader()
      reader.onload = eventPayload => {
        avatarUrl.value = normalizeText(eventPayload.target?.result)
      }
      reader.readAsDataURL(selectedFile)
      appMessage.success('头像更新成功')
    } catch (error) {
      console.error('头像上传失败:', error)
      appMessage.error('头像上传失败，请重试')
    }
  }

  /**
   * 保存学习偏好。
   *
   * :returns: 无返回值。
   */
  async function savePreferences(): Promise<void> {
    try {
      await updateHabitPreference({
        preferred_resource: preferenceForm.preferredResource,
        preferred_study_time: preferenceForm.preferredStudyTime,
        study_pace: preferenceForm.studyPace,
        learning_style: preferenceForm.learningStyle,
        study_duration: preferenceForm.studyDuration,
        review_frequency: preferenceForm.reviewFrequency,
        accept_challenge: preferenceForm.acceptChallenge,
        daily_goal_minutes: preferenceForm.dailyGoalMinutes,
        weekly_goal_days: preferenceForm.weeklyGoalDays
      })
      appMessage.success('学习偏好已更新')
    } catch (error) {
      console.error('更新学习偏好失败:', error)
      appMessage.error('学习偏好更新失败，请重试')
    }
  }

  /**
   * 修改密码。
   *
   * :returns: 无返回值。
   */
  async function changePassword(): Promise<void> {
    if (!passwordForm.oldPassword || !passwordForm.newPassword) {
      appMessage.warning('请填写完整的密码信息')
      return
    }
    if (passwordForm.newPassword.length < MIN_PASSWORD_LENGTH) {
      appMessage.warning(`新密码长度不能少于${MIN_PASSWORD_LENGTH}个字符`)
      return
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      appMessage.warning('两次输入的密码不一致')
      return
    }

    savingPassword.value = true
    try {
      await changePasswordApi({
        old_password: passwordForm.oldPassword,
        new_password: passwordForm.newPassword
      })
      appMessage.success('密码修改成功')
      passwordForm.oldPassword = ''
      passwordForm.newPassword = ''
      passwordForm.confirmPassword = ''
    } catch (error) {
      console.error('修改密码失败:', error)
      const payload = asRecord(error)
      appMessage.error(normalizeText(payload.message) || '修改密码失败，请检查原密码是否正确')
    } finally {
      savingPassword.value = false
    }
  }

  onMounted(() => {
    void loadUserInfo()
  })

  return {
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
  }
}

/**
 * 构造默认账户信息表单。
 *
 * :returns: 默认账户表单。
 */
function buildDefaultAccountForm(): AccountForm {
  return {
    username: '',
    realName: '',
    studentId: '',
    email: '',
    phone: ''
  }
}

/**
 * 构造默认学习偏好表单。
 *
 * :returns: 默认偏好表单。
 */
function buildDefaultPreferenceForm(): PreferenceForm {
  return {
    preferredResource: 'video',
    preferredStudyTime: 'evening',
    studyPace: 'moderate',
    learningStyle: 'visual',
    studyDuration: 'medium',
    reviewFrequency: 'weekly',
    acceptChallenge: 'moderate',
    dailyGoalMinutes: 60,
    weeklyGoalDays: 5
  }
}

/**
 * 将用户信息接口返回映射为内部账户表单。
 *
 * :param rawPayload: 用户信息响应。
 * :returns: 账户信息表单。
 */
function normalizeUserInfoPayload(rawPayload: unknown): AccountForm & { avatarUrl: string } {
  const payload = asRecord(rawPayload)
  return {
    username: normalizeText(payload.username),
    realName: normalizeText(payload.real_name),
    studentId: normalizeText(payload.student_id),
    email: normalizeText(payload.email),
    phone: normalizeText(payload.phone),
    avatarUrl: toBackendAbsoluteUrl(normalizeText(payload.avatar))
  }
}

/**
 * 将学习偏好接口返回映射为内部表单。
 *
 * :param rawPayload: 学习偏好响应。
 * :returns: 偏好表单。
 */
function normalizePreferencePayload(rawPayload: unknown): PreferenceForm {
  const preferencePayload = asRecord(rawPayload)

  return {
    ...buildDefaultPreferenceForm(),
    preferredResource: normalizeText(preferencePayload.preferred_resource) || 'video',
    preferredStudyTime: normalizeText(preferencePayload.preferred_study_time) || 'evening',
    studyPace: normalizeText(preferencePayload.study_pace) || 'moderate',
    learningStyle: normalizeText(preferencePayload.learning_style) || 'visual',
    studyDuration: normalizeText(preferencePayload.study_duration) || 'medium',
    reviewFrequency: normalizeText(preferencePayload.review_frequency) || 'weekly',
    acceptChallenge: normalizeText(preferencePayload.accept_challenge) || 'moderate',
    dailyGoalMinutes: normalizeNumber(preferencePayload.daily_goal_minutes, 60),
    weeklyGoalDays: normalizeNumber(preferencePayload.weekly_goal_days, 5)
  }
}
