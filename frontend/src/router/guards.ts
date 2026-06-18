/**
 * 路由守卫配置。
 *
 * :Project: adaptive-edu
 * :File: guards.ts
 * :Author: Qintsg
 * :Date: 2026-06-13
 */
import type { Router, RouteLocationNormalized } from 'vue-router'
import { useUserStore } from '@/stores/user'
import { useCourseStore } from '@/stores/course'
import {
  appMessage,
  failLoadingBar,
  finishLoadingBar,
  notifyErrorWithAction,
  startLoadingBar
} from '@/utils/feedback'
import { resolveRouteTitle } from './routeTitles'

type UserStore = ReturnType<typeof useUserStore>
type RouteName = 'StudentDashboard' | 'TeacherDashboard' | 'AdminDashboard'
type UserRole = 'student' | 'teacher' | 'admin'

/**
 * 角色与首页路由映射
 */
const roleHomeMap: Record<UserRole, RouteName> = {
  student: 'StudentDashboard',
  teacher: 'TeacherDashboard',
  admin: 'AdminDashboard'
}

/**
 * 检查用户是否具有所需角色权限
 * :param userStore: 用户状态存储。
 * :param requiredRole: 所需角色。
 * :returns: 是否具有权限。
 */
const hasRolePermission = (userStore: UserStore, requiredRole: unknown): boolean => {
  if (!requiredRole) return true

  const userRole = userStore.userRole

  // 管理员拥有所有权限
  if (userRole === 'admin') return true

  // 检查角色匹配
  return userRole === requiredRole
}

/**
 * 获取用户登录后的默认跳转路由
 *
 * :param userStore: 用户状态存储。
 * :returns: 路由名称。
 */
const getDefaultRouteForUser = (userStore: UserStore): RouteName | null => {
  const role = userStore.userRole
  return role === 'student' || role === 'teacher' || role === 'admin' ? roleHomeMap[role] : null
}

/**
 * 检查是否需要跳过课程选择检查
 *
 * :param to: 目标路由。
 * :returns: 是否跳过课程选择检查。
 */
const shouldSkipCourseCheck = (to: RouteLocationNormalized): boolean => {
  // 检查路由及其匹配的父路由中是否有跳过课程检查的标记
  return to.matched.some(record => record.meta.skipCourseCheck)
}

/**
 * 设置页面标题
 *
 * :param to: 目标路由。
 */
const setPageTitle = (to: RouteLocationNormalized): void => {
  const baseTitle = '自适应学习系统'
  const pageTitle = resolveRouteTitle(to.meta.title, to)
  document.title = pageTitle ? `${pageTitle} - ${baseTitle}` : baseTitle
}

/**
 * 判断是否为部署更新后旧 chunk 失效。
 *
 * :param error: 路由错误。
 * :returns: 是否为 chunk 加载失败。
 */
function isChunkLoadError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error)
  return /Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk|ChunkLoadError/i.test(message)
}

/**
 * 注册路由守卫
 *
 * :param router: Vue Router 实例。
 * :returns: 无返回值。
 */
export function setupRouterGuards(router: Router): void {
  // 全局前置守卫
  router.beforeEach(async (to) => {
    startLoadingBar()
    setPageTitle(to)

    const userStore = useUserStore()
    const courseStore = useCourseStore()

    // 确保用户状态已恢复（尤其是刷新页面后）
    if (userStore.token && !userStore.user) {
      await userStore.fetchUserInfo()
    }

    // 检查是否需要认证
    const requiresAuth = to.matched.some(record => record.meta.requiresAuth)
    const isGuestRoute = to.matched.some(record => record.meta.guest)

    // 未登录用户访问需要认证的页面
    if (requiresAuth && !userStore.isLoggedIn) {
      appMessage.warning('请先登录')
      return {
        name: 'Login',
        query: { redirect: to.fullPath }  // 保存原目标路径，登录后跳转
      }
    }

    // 已登录用户访问游客页面（登录、注册等）
    if (isGuestRoute && userStore.isLoggedIn) {
      const defaultRoute = getDefaultRouteForUser(userStore)
      if (defaultRoute) {
        return { name: defaultRoute }
      }
    }

    // 检查角色权限
    const requiredRole = to.matched.find(record => record.meta.role)?.meta.role
    if (requiredRole && !hasRolePermission(userStore, requiredRole)) {
      appMessage.error('没有访问权限')
      return { name: 'Forbidden' }
    }

    // 学生端：检查是否已选择课程（除了课程选择页和设置页）
    if (userStore.isStudent &&
      to.path.startsWith('/student') &&
      !shouldSkipCourseCheck(to)) {
      // 确保从localStorage恢复课程状态
      if (!courseStore.hasCourse) {
        courseStore.init()
      }
      if (!courseStore.hasCourse) {
        return { name: 'CourseSelect' }
      }
    }

    return true
  })

  // 全局后置守卫
  router.afterEach(() => {
    finishLoadingBar()
  })

  // 全局错误处理
  router.onError((error) => {
    console.error('路由错误:', error)
    failLoadingBar()
    if (isChunkLoadError(error)) {
      notifyErrorWithAction('应用已更新', '当前页面资源已失效，请刷新后继续使用。', {
        label: '刷新页面',
        onClick: () => window.location.reload()
      })
      return
    }

    appMessage.error('页面加载失败，请刷新重试')
  })
}

/**
 * 导出角色首页映射供其他模块使用
 */
export { roleHomeMap, getDefaultRouteForUser }
