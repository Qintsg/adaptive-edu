/**
 * 路由守卫单元测试。
 *
 * :Project: adaptive-edu
 * :File: guards.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-13
 */
import type { NavigationFailure, RouteLocationNormalized, Router } from 'vue-router'

import { setupRouterGuards } from '../guards'

const startLoadingBarMock = vi.hoisted(() => vi.fn())
const finishLoadingBarMock = vi.hoisted(() => vi.fn())
const failLoadingBarMock = vi.hoisted(() => vi.fn())
const warningMessageMock = vi.hoisted(() => vi.fn())
const errorMessageMock = vi.hoisted(() => vi.fn())
const notifyErrorWithActionMock = vi.hoisted(() => vi.fn())

const userStoreMock = vi.hoisted(() => ({
  token: '',
  user: null as unknown,
  userRole: '',
  isLoggedIn: false,
  isStudent: false,
  fetchUserInfo: vi.fn()
}))

const courseStoreMock = vi.hoisted(() => ({
  hasCourse: false,
  init: vi.fn()
}))

vi.mock('@/utils/feedback', () => ({
  appMessage: {
    warning: warningMessageMock,
    error: errorMessageMock,
    success: vi.fn(),
    info: vi.fn()
  },
  failLoadingBar: failLoadingBarMock,
  finishLoadingBar: finishLoadingBarMock,
  notifyErrorWithAction: notifyErrorWithActionMock,
  startLoadingBar: startLoadingBarMock
}))

vi.mock('@/stores/user', () => ({
  useUserStore: () => userStoreMock
}))

vi.mock('@/stores/course', () => ({
  useCourseStore: () => courseStoreMock
}))

type BeforeEachGuard = (to: RouteLocationNormalized) => Promise<unknown>
type AfterEachGuard = () => void
type ErrorHandler = (
  error: Error,
  to: RouteLocationNormalized,
  from: RouteLocationNormalized,
  failure?: NavigationFailure
) => void

interface RouterStub extends Pick<Router, 'beforeEach' | 'afterEach' | 'onError'> {
  beforeEachGuard?: BeforeEachGuard
  afterEachGuard?: AfterEachGuard
  errorHandler?: ErrorHandler
}

function createRoute(meta: Record<string, unknown> = {}, fullPath = '/admin/dashboard'): RouteLocationNormalized {
  return {
    fullPath,
    matched: [{ meta }] as RouteLocationNormalized['matched'],
    meta,
    path: fullPath
  } as RouteLocationNormalized
}

function createRouterStub(): RouterStub {
  return {
    beforeEach(callback) {
      this.beforeEachGuard = callback as BeforeEachGuard
      return () => undefined
    },
    afterEach(callback) {
      this.afterEachGuard = callback as AfterEachGuard
      return () => undefined
    },
    onError(callback) {
      this.errorHandler = callback
      return () => undefined
    }
  } as RouterStub
}

describe('router/guards', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    userStoreMock.token = ''
    userStoreMock.user = null
    userStoreMock.userRole = ''
    userStoreMock.isLoggedIn = false
    userStoreMock.isStudent = false
    courseStoreMock.hasCourse = false
  })

  it('starts and finishes the loading bar around navigation', async () => {
    const router = createRouterStub()
    setupRouterGuards(router as Router)

    const result = await router.beforeEachGuard?.(createRoute({ requiresAuth: true }))
    router.afterEachGuard?.()

    expect(startLoadingBarMock).toHaveBeenCalledTimes(1)
    expect(finishLoadingBarMock).toHaveBeenCalledTimes(1)
    expect(result).toEqual({ name: 'Login', query: { redirect: '/admin/dashboard' } })
    expect(warningMessageMock).toHaveBeenCalledWith('请先登录')
  })

  it('marks the loading bar as failed on router errors', () => {
    const router = createRouterStub()
    setupRouterGuards(router as Router)

    router.errorHandler?.(new Error('chunk failed'), createRoute(), createRoute())

    expect(failLoadingBarMock).toHaveBeenCalledTimes(1)
  })

  it('guides users to refresh when lazy route chunks are stale', () => {
    const router = createRouterStub()
    setupRouterGuards(router as Router)

    router.errorHandler?.(
      new Error('Failed to fetch dynamically imported module: /assets/dashboard.123.js'),
      createRoute(),
      createRoute()
    )

    expect(failLoadingBarMock).toHaveBeenCalledTimes(1)
    expect(notifyErrorWithActionMock).toHaveBeenCalledWith(
      '应用已更新',
      '当前页面资源已失效，请刷新后继续使用。',
      expect.objectContaining({
        label: '刷新页面',
        onClick: expect.any(Function)
      })
    )
    expect(errorMessageMock).not.toHaveBeenCalled()
  })
})
