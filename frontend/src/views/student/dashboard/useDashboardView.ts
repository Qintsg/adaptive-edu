/**
 * 学生仪表盘状态与数据映射。
 *
 * :Project: adaptive-edu
 * :File: useDashboardView.ts
 * :Author: Qintsg
 * :Date: 2026-06-13
 */
import { computed, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'

import { getStudentDashboardOverview } from '@/api/student/learning'
import { useCourseStore } from '@/stores/course'
import { useUserStore } from '@/stores/user'
import { extractApiErrorMessage } from '@/api'
import {
  getNodeStatusText,
  getNodeTagType,
  getTodoTagType,
  normalizeDashboardOverview,
  type DashboardOverviewModel,
  type DashboardTodoItem
} from './dashboardModels'

/**
 * 创建空仪表盘模型。
 *
 * :returns: 空视图模型。
 */
function createEmptyDashboardModel(): DashboardOverviewModel {
  return {
    progressPercent: 0,
    studyHours: 0,
    completedTasks: 0,
    totalNodes: 0,
    masteredPoints: 0,
    continueNode: null,
    todos: [],
    weakPoints: [],
    activity: [],
    feedback: null,
    agentRun: null,
    radarData: []
  }
}

/**
 * 使用学生仪表盘状态。
 *
 * :returns: 仪表盘渲染和交互状态。
 */
export function useDashboardView() {
  const router = useRouter()
  const userStore = useUserStore()
  const courseStore = useCourseStore()
  const loading = ref(false)
  const errorMessage = ref('')
  const overview = ref<DashboardOverviewModel>(createEmptyDashboardModel())
  const username = computed(() => userStore.username || '同学')

  const greeting = computed(() => {
    const hour = new Date().getHours()
    if (hour < 6) return '夜深了，注意休息哦'
    if (hour < 12) return '早上好！从最关键的一步开始'
    if (hour < 14) return '中午好！轻量复盘也算前进'
    if (hour < 18) return '下午好！先推进当前节点'
    return '晚上好！把下一步收个尾'
  })

  const hasCourse = computed(() => Boolean(courseStore.courseId))
  const hasError = computed(() => Boolean(errorMessage.value))

  /**
   * 加载仪表盘数据。
   *
   * :returns: 无返回值。
   */
  async function loadDashboardData(): Promise<void> {
    if (!courseStore.courseId) {
      overview.value = createEmptyDashboardModel()
      loading.value = false
      return
    }

    loading.value = true
    errorMessage.value = ''
    try {
      const payload = await getStudentDashboardOverview(Number(courseStore.courseId))
      overview.value = normalizeDashboardOverview(payload)
    } catch (error) {
      overview.value = createEmptyDashboardModel()
      errorMessage.value = extractApiErrorMessage(error)
    } finally {
      loading.value = false
    }
  }

  /**
   * 按 URL 跳转。
   *
   * :param url: 前端路由地址。
   * :returns: 无返回值。
   */
  function goTo(url: string): void {
    void router.push(url)
  }

  /**
   * 跳转继续学习动作。
   *
   * :returns: 无返回值。
   */
  function goToContinue(): void {
    const targetUrl = overview.value.continueNode?.taskUrl || '/student/learning-path'
    goTo(targetUrl)
  }

  /**
   * 跳转待办动作。
   *
   * :param todo: 待办项。
   * :returns: 无返回值。
   */
  function goToTodo(todo: DashboardTodoItem): void {
    goTo(todo.actionUrl)
  }

  onMounted(() => {
    void loadDashboardData()
  })

  watch(() => courseStore.courseContextKey, () => {
    void loadDashboardData()
  })

  return {
    courseStore,
    errorMessage,
    getNodeStatusText,
    getNodeTagType,
    getTodoTagType,
    goTo,
    goToContinue,
    goToTodo,
    greeting,
    hasCourse,
    hasError,
    loadDashboardData,
    loading,
    overview,
    username
  }
}
