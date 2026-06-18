<template>
  <n-layout class="default-layout" has-sider>
    <n-layout-sider
      v-if="!isMobile"
      class="layout-sidebar glass-sidebar"
      collapse-mode="width"
      :collapsed="isCollapsed"
      :collapsed-width="72"
      :width="252"
      :native-scrollbar="false"
      :bordered="false"
      @update:collapsed="setCollapsed"
    >
      <button
        class="sidebar-logo"
        :class="{ 'is-collapsed': isCollapsed }"
        type="button"
        :aria-label="`返回${systemTitle}首页`"
        :title="`返回${systemTitle}首页`"
        @click="goHome"
      >
        <img src="/images/logo.svg" alt="Logo" class="logo-image" />
        <transition name="fade">
          <span v-show="!isCollapsed" class="logo-text">{{ systemTitle }}</span>
        </transition>
      </button>

      <TheSidebar :is-collapse="isCollapsed" />
    </n-layout-sider>

    <n-drawer v-model:show="mobileDrawerVisible" placement="left" :width="280" class="layout-mobile-drawer">
      <n-drawer-content :title="systemTitle" closable native-scrollbar>
        <template #header>
          <button
            class="mobile-drawer-header"
            type="button"
            :aria-label="`返回${systemTitle}首页`"
            :title="`返回${systemTitle}首页`"
            @click="goHome"
          >
            <img src="/images/logo.svg" alt="Logo" class="logo-image" />
            <span class="logo-text">{{ systemTitle }}</span>
          </button>
        </template>
        <TheSidebar :is-collapse="false" @select="closeMobileDrawer" />
      </n-drawer-content>
    </n-drawer>

    <n-layout class="layout-main-container">
      <div class="layout-ambient" aria-hidden="true" />

      <n-layout-header class="layout-header glass-header">
        <div class="header-left">
          <n-tooltip trigger="hover">
            <template #trigger>
              <button
                class="collapse-trigger"
                type="button"
                :aria-label="collapseButtonLabel"
                @click="handleSidebarTrigger"
              >
                <AppIcon :name="sidebarTriggerIcon" :size="22" />
              </button>
            </template>
            {{ collapseButtonLabel }}
          </n-tooltip>

          <nav class="breadcrumb" aria-label="当前位置">
            <template v-for="(item, index) in breadcrumbItems" :key="item.key">
              <span v-if="index > 0" class="breadcrumb-separator">/</span>
              <span class="breadcrumb-current" :class="{ 'is-parent': !item.current }">
                {{ item.title }}
              </span>
            </template>
          </nav>
        </div>

        <div class="header-right">
          <LayoutCourseSwitcher
            :visible="showCourseSelector"
            :current-course="currentCourse"
            :courses="courses"
            :user-role="userRole"
            @change="handleCourseChange"
          />

          <LayoutUserMenu
            :avatar-url="avatarUrl"
            :avatar-text="avatarText"
            :display-name="displayName"
            :user-role="userRole"
            @command="handleUserCommand"
          />
        </div>
      </n-layout-header>

      <n-alert
        v-if="!isOnline"
        class="network-alert"
        type="warning"
        title="网络已断开"
        description="当前更改可能无法提交，恢复网络后请重试。"
        show-icon
        :bordered="false"
      />

      <n-layout-content class="layout-main" :native-scrollbar="false">
        <div class="layout-content-shell">
          <router-view v-slot="{ Component, route: viewRoute }">
            <transition name="page-fade" mode="out-in">
              <component :is="Component" :key="resolveRouteKey(viewRoute)" />
            </transition>
          </router-view>
        </div>
      </n-layout-content>
    </n-layout>
  </n-layout>
</template>

<script setup lang="ts">
/**
 * 默认布局组件。
 *
 * :Project: adaptive-edu
 * :File: DefaultLayout.vue
 * :Author: Qintsg
 * :Date: 2026-06-13
 */
import { computed, onMounted, ref, watch } from 'vue'
import type { RouteLocationNormalizedLoaded } from 'vue-router'
import { useRoute, useRouter } from 'vue-router'
import {
  NDrawer,
  NDrawerContent,
  NAlert,
  NLayout,
  NLayoutContent,
  NLayoutHeader,
  NLayoutSider,
  NTooltip
} from 'naive-ui'

import { selectCourse as selectCourseApi } from '@/api/course'
import AppIcon from '@/components/common/AppIcon.vue'
import { useBreakpoint } from '@/composables/useBreakpoint'
import { useNetworkStatus } from '@/composables/useNetworkStatus'
import { buildBreadcrumbs } from '@/router/routeTitles'
import { useCourseStore } from '@/stores/course'
import { useThemeStore, type ThemePreference } from '@/stores/theme'
import { useUserStore } from '@/stores/user'
import { toBackendAbsoluteUrl } from '@/api/backend'
import { confirmAction, showError, showSuccess, showInfo } from '@/utils/feedback'

import LayoutCourseSwitcher from './LayoutCourseSwitcher.vue'
import LayoutUserMenu from './LayoutUserMenu.vue'
import TheSidebar from './TheSidebar.vue'

type UserRole = 'student' | 'teacher' | 'admin' | ''

interface UserProfileSummary {
  displayName: string
  avatar: string
  username: string
}

interface CourseSummary {
  courseId: number | string | null
  classId: number | string | null
  courseName: string
  className: string
}

interface LayoutCourseSummary {
  course_id: number | string
  course_name: string
  class_id?: number | string | null
  class_name?: string | null
}

const SIDEBAR_COLLAPSED_KEY = 'sidebar_collapsed'

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()
const courseStore = useCourseStore()
const themeStore = useThemeStore()
const { isMobile, isTablet } = useBreakpoint()
const { isOnline } = useNetworkStatus()

/**
 * 读取持久化侧栏折叠状态。
 *
 * :returns: 是否折叠。
 */
function readPersistedSidebarState(): boolean {
  return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === 'true'
}

const isCollapsed = ref(readPersistedSidebarState())
const mobileDrawerVisible = ref(false)
const userRole = computed<UserRole>(() => {
  const role = userStore.userRole
  return role === 'student' || role === 'teacher' || role === 'admin' ? role : ''
})

/**
 * 将未知值收敛为可展示文本。
 *
 * :param value: 待转换值。
 * :returns: 去空白后的文本。
 */
function normalizeText(value: unknown): string {
  if (value === null || value === undefined) return ''
  return String(value).trim()
}

/**
 * 判断值是否为普通对象。
 *
 * :param value: 待判断值。
 * :returns: 是否为记录对象。
 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/**
 * 将用户对象收敛为顶栏展示模型。
 *
 * :param value: store 中的用户对象。
 * :returns: 顶栏用户摘要。
 */
function normalizeUserProfile(value: unknown): UserProfileSummary {
  const userInfo = isRecord(value) ? value : {}
  const displayName = normalizeText(userInfo.real_name ?? userInfo.username) || '用户'
  return {
    displayName,
    avatar: normalizeText(userInfo.avatar),
    username: normalizeText(userInfo.username) || displayName
  }
}

/**
 * 将课程对象收敛为切课需要的字段。
 *
 * :param value: 课程对象。
 * :returns: 课程摘要。
 */
function normalizeCourseSummary(value: unknown): CourseSummary {
  const courseInfo = isRecord(value) ? value : {}
  return {
    courseId: (courseInfo.course_id ?? courseInfo.id ?? null) as number | string | null,
    classId: (courseInfo.class_id ?? courseInfo.classId ?? null) as number | string | null,
    courseName: normalizeText(courseInfo.course_name ?? courseInfo.name),
    className: normalizeText(courseInfo.class_name ?? courseInfo.className)
  }
}

/**
 * 生成页面组件 key，保证同一路由参数切换时能刷新视图。
 *
 * :param value: 当前 route 对象。
 * :returns: 稳定 key。
 */
function resolveRouteKey(value: RouteLocationNormalizedLoaded): string {
  return normalizeText(value.fullPath || value.path || value.name) || homeRoute.value
}

const currentUserProfile = computed(() => normalizeUserProfile(userStore.user))
const displayName = computed(() => currentUserProfile.value.displayName)
const avatarUrl = computed(() => {
  const rawAvatar = currentUserProfile.value.avatar
  return rawAvatar ? toBackendAbsoluteUrl(rawAvatar) : null
})

const avatarText = computed(() => {
  const name = displayName.value
  return name.charAt(0).toUpperCase()
})

const showCourseSelector = computed(() => ['student', 'teacher'].includes(userRole.value))

/**
 * 将 store 课程转换为顶栏切换器可用模型。
 *
 * :param value: store 课程对象。
 * :returns: 顶栏课程模型。
 */
function toLayoutCourseSummary(value: unknown): LayoutCourseSummary | null {
  const course = normalizeCourseSummary(value)
  if (!course.courseId) {
    return null
  }

  return {
    course_id: course.courseId,
    course_name: course.courseName || '未命名课程',
    class_id: course.classId,
    class_name: course.className
  }
}

const currentCourse = computed<LayoutCourseSummary | null>(() => toLayoutCourseSummary(courseStore.currentCourse))
const courses = computed<LayoutCourseSummary[]>(() => (
  courseStore.courses
    .map(course => toLayoutCourseSummary(course))
    .filter((course): course is LayoutCourseSummary => course !== null)
))
const systemTitle = computed(() => {
  const titles: Record<Exclude<UserRole, ''>, string> = {
    student: '自适应学习',
    teacher: '教师端',
    admin: '管理后台'
  }
  return userRole.value ? titles[userRole.value] : '自适应学习'
})

const homeRoute = computed(() => {
  const homes: Record<Exclude<UserRole, ''>, string> = {
    student: '/student/dashboard',
    teacher: '/teacher/dashboard',
    admin: '/admin/dashboard'
  }
  return userRole.value ? homes[userRole.value] : '/'
})

const breadcrumbItems = computed(() => {
  const items = buildBreadcrumbs(route)
  if (items.length > 0) {
    return items
  }

  return [{
    key: 'home',
    title: systemTitle.value,
    current: true
  }]
})

const sidebarTriggerIcon = computed(() => {
  if (isMobile.value) {
    return 'Navigation'
  }
  return isCollapsed.value ? 'Navigation' : 'List'
})

const collapseButtonLabel = computed(() => {
  if (isMobile.value) {
    return '打开导航'
  }
  return isCollapsed.value ? '展开侧边栏' : '折叠侧边栏'
})

/**
 * 设置桌面侧栏折叠状态并持久化。
 *
 * :param collapsed: 是否折叠。
 * :returns: 无返回值。
 */
function setCollapsed(collapsed: boolean): void {
  isCollapsed.value = collapsed
  localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(collapsed))
}

/**
 * 响应顶栏侧栏按钮。
 *
 * :returns: 无返回值。
 */
function handleSidebarTrigger(): void {
  if (isMobile.value) {
    mobileDrawerVisible.value = true
    return
  }

  setCollapsed(!isCollapsed.value)
}

/**
 * 关闭移动端导航抽屉。
 *
 * :returns: 无返回值。
 */
function closeMobileDrawer(): void {
  mobileDrawerVisible.value = false
}

/**
 * 返回当前角色首页。
 *
 * :returns: 无返回值。
 */
function goHome(): void {
  mobileDrawerVisible.value = false
  void router.push(homeRoute.value)
}

/**
 * 处理课程切换。
 *
 * :param command: 课程对象或切课命令。
 * :returns: 无返回值。
 */
async function handleCourseChange(command: LayoutCourseSummary | 'switch'): Promise<void> {
  if (command === 'switch') {
    await router.push({ name: 'CourseSelect' })
    return
  }

  const selectedCourse = normalizeCourseSummary(command)
  if (!selectedCourse.courseId) return

  try {
    const selectedCourseResponse = normalizeCourseSummary(await selectCourseApi({
      course_id: selectedCourse.courseId,
      class_id: selectedCourse.classId
    }))
    courseStore.setCurrentCourse({
      course_id: selectedCourseResponse.courseId || selectedCourse.courseId,
      course_name: selectedCourseResponse.courseName || selectedCourse.courseName,
      class_id: selectedCourseResponse.classId || selectedCourse.classId,
      class_name: selectedCourseResponse.className || selectedCourse.className
    })
    showSuccess(`已切换到课程：${selectedCourseResponse.courseName || selectedCourse.courseName}`)
  } catch (error) {
    console.error('切换课程失败:', error)
    showError('切换课程失败，请稍后重试')
  }
}

/**
 * 解析用户菜单主题命令。
 *
 * :param command: 菜单命令。
 * :returns: 主题偏好；无法识别时返回 null。
 */
function normalizeThemeCommand(command: string): ThemePreference | null {
  const preference = command.replace('theme:', '')
  return preference === 'light' || preference === 'dark' || preference === 'system' ? preference : null
}

/**
 * 处理用户菜单命令。
 *
 * :param command: 菜单命令。
 * :returns: 无返回值。
 */
async function handleUserCommand(command: string): Promise<void> {
  if (command.startsWith('theme:')) {
    const preference = normalizeThemeCommand(command)
    if (preference) {
      themeStore.setPreference(preference)
    }
    return
  }

  switch (command) {
    case 'profile':
      if (userRole.value === 'student') {
        await router.push({ name: 'StudentProfile' })
      } else if (userRole.value === 'teacher') {
        await router.push({ name: 'TeacherSettings' })
      } else if (userRole.value === 'admin') {
        await router.push({ name: 'AdminSettings' })
      }
      break
    case 'settings':
      if (userRole.value === 'student') {
        await router.push({ name: 'StudentSettings' })
      } else if (userRole.value === 'teacher') {
        await router.push({ name: 'TeacherSettings' })
      } else if (userRole.value === 'admin') {
        await router.push({ name: 'AdminSettings' })
      }
      break
    case 'system-settings':
      if (userRole.value === 'admin') {
        await router.push({ name: 'AdminSettings' })
      }
      break
    case 'logout':
      await handleLogout()
      break
  }
}

/**
 * 处理退出登录。
 *
 * :returns: 无返回值。
 */
async function handleLogout(): Promise<void> {
  try {
    await confirmAction({
      title: '退出确认',
      content: '确定要退出登录吗？',
      positiveText: '确定退出',
      negativeText: '取消'
    })

    userStore.logout()
    mobileDrawerVisible.value = false

    showSuccess('已退出登录')
    setTimeout(() => {
      courseStore.clearSelection()
    }, 0)
  } catch {
    // 用户取消
  }
}

onMounted(async () => {
  await userStore.fetchMenu()
  if (showCourseSelector.value) {
    void courseStore.fetchCourses()
  }
})

watch(isTablet, (tablet) => {
  if (tablet) {
    setCollapsed(true)
  }
}, { immediate: true })

watch(isMobile, (mobile) => {
  if (!mobile) {
    mobileDrawerVisible.value = false
  }
})

watch(isOnline, (online, wasOnline) => {
  if (online && wasOnline === false) {
    showInfo('网络已恢复')
  }
})

watch(
  () => route.fullPath,
  () => {
    mobileDrawerVisible.value = false
    if (showCourseSelector.value && (!courses.value.length || !currentCourse.value)) {
      void courseStore.fetchCourses()
    }
  }
)
</script>

<style scoped src="./DefaultLayout.css"></style>
