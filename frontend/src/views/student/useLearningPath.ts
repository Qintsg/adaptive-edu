/**
 * 学生学习路径视图状态与动作。
 *
 * :Project: adaptive-edu
 * :File: useLearningPath.ts
 * :Author: Qintsg
 * :Date: 2026-06-14
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter, type RouteLocationRaw } from 'vue-router'

import { getAgentRun, applyGeneratedResourcesToPath } from '@/api/student/agent'
import { getStudentDashboardOverview, getLearningPath, refreshLearningPathWithAI, skipPathNode, startLearningNode, completePathNode } from '@/api/student/learning'
import { appDialog, appMessage } from '@/utils/feedback'
import { useCourseStore } from '@/stores/course'
import { useAIProgress } from '@/composables/useAIProgress'
import {
  buildLearningPathOverview,
  getNodeStatusText,
  getNodeTagType,
  groupLearningPathNodesByStage,
  normalizeLearningPathAgentSuggestion,
  normalizeLearningPathNodes,
  normalizeLearningPathPayload,
  normalizeLearningPathRefreshSummary,
  normalizeTextOrFallback,
  type LearningPathAgentSuggestionModel,
  type LearningPathNodeModel,
  type LearningPathOverviewModel,
  type LearningPathStageGroupModel
} from './learningPathModels'

const AGENT_SUGGESTION_DISMISS_KEY = 'student.learning-path.agent-suggestion.dismissed'
const REFRESH_PROGRESS_STAGES = [
  { at: 0, text: '第 1 阶段 · 分析画像与课程上下文' },
  { at: 20, text: '第 2 阶段 · 图谱寻路与前置约束' },
  { at: 55, text: '第 3 阶段 · 编排资源与阶段测试' },
  { at: 82, text: '同步已完成节点并重排后续任务' },
  { at: 92, text: '即将完成，请稍候' }
]

let refreshRetryTimer: ReturnType<typeof setTimeout> | null = null
let learningPathRequestSequence = 0
let agentSuggestionRequestSequence = 0

function formatDuration(minutes: number): string {
  /**
   * 将分钟数格式化为路径页可读文案。
   *
   * :param minutes: 分钟数。
   * :returns: 可读时长。
   */
  if (minutes <= 0) return '0 分钟'
  const hours = Math.floor(minutes / 60)
  const remainder = minutes % 60
  if (hours > 0 && remainder > 0) return `约 ${hours} 小时 ${remainder} 分钟`
  if (hours > 0) return `约 ${hours} 小时`
  return `约 ${minutes} 分钟`
}

function buildTaskRoute(node: LearningPathNodeModel, options: { review?: boolean; viewReport?: boolean } = {}): RouteLocationRaw {
  /**
   * 构造路径节点跳转地址。
   *
   * :param node: 路径节点。
   * :param options: 跳转模式。
   * :returns: 路由目标。
   */
  return {
    path: `/student/task/${node.nodeId}`,
    query: {
      pointId: node.pointId,
      nodeType: node.nodeTypeText || 'study',
      ...(options.review ? { review: 'true' } : {}),
      ...(options.viewReport ? { viewReport: 'true' } : {})
    }
  }
}

function readRouteQueryValue(rawValue: unknown): string {
  /**
   * 读取并收敛路由查询参数文本。
   *
   * :param rawValue: 路由查询参数。
   * :returns: 收敛后的文本。
   */
  if (Array.isArray(rawValue)) return String(rawValue[0] ?? '').trim()
  return String(rawValue ?? '').trim()
}

function readDismissedAgentSuggestion(courseId: number | string | null | undefined): string {
  /**
   * 读取当前课程的 Agent 建议忽略记录。
   *
   * :param courseId: 课程 ID。
   * :returns: 已忽略的运行 ID。
   */
  if (!courseId || typeof window === 'undefined') return ''
  return window.localStorage.getItem(`${AGENT_SUGGESTION_DISMISS_KEY}.${courseId}`) || ''
}

function writeDismissedAgentSuggestion(courseId: number | string | null | undefined, runId: string): void {
  /**
   * 写入当前课程的 Agent 建议忽略记录。
   *
   * :param courseId: 课程 ID。
   * :param runId: Agent 运行 ID。
   * :returns: 无返回值。
   */
  if (!courseId || typeof window === 'undefined') return
  window.localStorage.setItem(`${AGENT_SUGGESTION_DISMISS_KEY}.${courseId}`, runId)
}

function clearDismissedAgentSuggestion(courseId: number | string | null | undefined): void {
  /**
   * 清理当前课程的 Agent 建议忽略记录。
   *
   * :param courseId: 课程 ID。
   * :returns: 无返回值。
   */
  if (!courseId || typeof window === 'undefined') return
  window.localStorage.removeItem(`${AGENT_SUGGESTION_DISMISS_KEY}.${courseId}`)
}

function clearRefreshRetryTimer(): void {
  /**
   * 清理路径刷新轮询定时器。
   *
   * :returns: 无返回值。
   */
  if (refreshRetryTimer) {
    clearTimeout(refreshRetryTimer)
    refreshRetryTimer = null
  }
}

function invalidateLearningPathRequests(): void {
  /**
   * 让当前课程的路径与 Agent 建议请求失效。
   *
   * :returns: 无返回值。
   */
  learningPathRequestSequence += 1
  agentSuggestionRequestSequence += 1
}

function isCurrentLearningPathRequest(
  requestSequence: number,
  courseId: number | string | null | undefined,
  currentCourseId: number | string | null | undefined
): boolean {
  /**
   * 判断请求是否仍对应当前课程与最新轮次。
   *
   * :param requestSequence: 请求序号。
   * :param courseId: 请求时的课程 ID。
   * :param currentCourseId: 当前课程 ID。
   * :returns: 是否仍有效。
   */
  return requestSequence === learningPathRequestSequence && courseId === currentCourseId
}

export function useLearningPath() {
  const router = useRouter()
  const route = useRoute()
  const courseStore = useCourseStore()
  const aiProgress = useAIProgress({ stages: REFRESH_PROGRESS_STAGES })

  const loading = ref(true)
  const loadError = ref('')
  const needAssessment = ref(false)
  const assessmentHint = ref('请先完成初始评测')
  const refreshingPath = ref(false)
  const generating = ref(false)
  const refreshingMessage = ref('正在为你整理当前路径...')
  const pathNodes = ref<LearningPathNodeModel[]>([])
  const selectedNode = ref<LearningPathNodeModel | null>(null)
  const timelineRef = ref<HTMLElement | null>(null)
  const agentSuggestion = ref<LearningPathAgentSuggestionModel | null>(null)
  const agentSuggestionLoading = ref(false)
  const agentSuggestionApplying = ref(false)

  const overview = computed<LearningPathOverviewModel>(() => buildLearningPathOverview(pathNodes.value))
  const stageGroups = computed<LearningPathStageGroupModel[]>(() => groupLearningPathNodesByStage(pathNodes.value))
  const completedNodes = computed(() => overview.value.completedNodes)
  const totalNodes = computed(() => overview.value.totalNodes)
  const progressPercent = computed(() => overview.value.progressPercent)
  const remainingMinutesText = computed(() => formatDuration(overview.value.estimatedRemainingMinutes))
  const continueButtonLabel = computed(() => (overview.value.allCompleted ? '复盘路径' : '继续学习'))
  const aiProgressStageText = computed(() => normalizeTextOrFallback(aiProgress.stageText.value, '正在整理你的学习路径'))
  const aiProgressPercentage = computed(() => Number(aiProgress.progress.value) || 0)
  const isAiProgressRunning = computed(() => Boolean(aiProgress.isRunning.value))
  const isRefreshingRoute = computed(() => String(route.query.refreshing || '') === '1')
  const showRefreshingAnimation = computed(() => generating.value || refreshingPath.value || isAiProgressRunning.value)
  const dismissedAgentSuggestionId = computed(() => readDismissedAgentSuggestion(courseStore.courseId))
  const focusedPointId = computed(() => {
    return readRouteQueryValue(route.query.focus_point_id) || readRouteQueryValue(route.query.point_id)
  })
  const visibleAgentSuggestion = computed(() => {
    if (!agentSuggestion.value) return null
    return String(agentSuggestion.value.runId || '') === dismissedAgentSuggestionId.value ? null : agentSuggestion.value
  })
  const selectedStage = computed(() => stageGroups.value.find((stageGroup) => {
    if (!selectedNode.value) return false
    return stageGroup.nodes.some((node) => node.nodeId === selectedNode.value?.nodeId)
  }) || null)
  const selectedNodeLabel = computed(() => selectedNode.value ? `${selectedNode.value.pointName || selectedNode.value.titleText}` : '')

  function selectNode(node: LearningPathNodeModel): void {
    selectedNode.value = node
    nextTick(() => {
      const rootElement = timelineRef.value
      if (!rootElement) return
      const nodeElement = rootElement.querySelector<HTMLElement>(`[data-node-id="${node.nodeId}"]`)
      nodeElement?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    })
  }

  async function selectDefaultNode(requestSequence = learningPathRequestSequence, courseId = courseStore.courseId): Promise<void> {
    await nextTick()
    if (!isCurrentLearningPathRequest(requestSequence, courseId, courseStore.courseId)) return
    if (await selectFocusedNode(requestSequence, courseId)) return
    const currentNode = pathNodes.value.find((node) => node.timelineStatus === 'current')
    const firstPendingNode = pathNodes.value.find((node) => node.timelineStatus === 'pending')
    const fallbackNode = currentNode || firstPendingNode || pathNodes.value[0] || null
    if (fallbackNode) {
      selectNode(fallbackNode)
    }
  }

  async function selectFocusedNode(
    requestSequence = learningPathRequestSequence,
    courseId = courseStore.courseId
  ): Promise<boolean> {
    await nextTick()
    if (!isCurrentLearningPathRequest(requestSequence, courseId, courseStore.courseId)) return false
    const targetPointId = focusedPointId.value
    if (!targetPointId) return false
    const focusNode = pathNodes.value.find((node) => node.pointId === targetPointId)
    if (!focusNode) return false
    selectNode(focusNode)
    return true
  }

  function replacePathNodes(rawNodes: unknown[]): void {
    pathNodes.value = normalizeLearningPathNodes(rawNodes)
  }

  async function loadAgentSuggestion(): Promise<void> {
    const courseId = courseStore.courseId
    if (!courseId) {
      agentSuggestionRequestSequence += 1
      agentSuggestion.value = null
      agentSuggestionLoading.value = false
      return
    }
    const requestSequence = ++agentSuggestionRequestSequence
    agentSuggestionLoading.value = true
    try {
      const overviewPayload = await getStudentDashboardOverview(Number(courseId))
      if (requestSequence !== agentSuggestionRequestSequence || courseId !== courseStore.courseId) return
      const agentRunSummary = overviewPayload.agent_run
      if (!agentRunSummary || agentRunSummary.run_type !== 'learning_package' || !agentRunSummary.run_id) {
        agentSuggestion.value = null
        return
      }
      const runId = Number(agentRunSummary.run_id)
      if (Number.isNaN(runId)) {
        agentSuggestion.value = null
        return
      }
      const dismissedRunId = readDismissedAgentSuggestion(courseId)
      if (dismissedRunId && dismissedRunId === String(runId)) {
        agentSuggestion.value = null
        return
      }
      const runDetail = await getAgentRun(Number(courseId), runId)
      if (requestSequence !== agentSuggestionRequestSequence || courseId !== courseStore.courseId) return
      agentSuggestion.value = normalizeLearningPathAgentSuggestion(runDetail)
    } catch (error) {
      if (requestSequence !== agentSuggestionRequestSequence || courseId !== courseStore.courseId) return
      console.error('加载 Agent 绑定建议失败:', error)
      agentSuggestion.value = null
    } finally {
      if (requestSequence === agentSuggestionRequestSequence) {
        agentSuggestionLoading.value = false
      }
    }
  }

  async function loadLearningPath(): Promise<void> {
    const courseId = courseStore.courseId
    if (!courseId) {
      invalidateLearningPathRequests()
      pathNodes.value = []
      selectedNode.value = null
      agentSuggestion.value = null
      loading.value = false
      loadError.value = ''
      needAssessment.value = false
      assessmentHint.value = '请先完成初始评测'
      refreshingPath.value = false
      generating.value = false
      refreshingMessage.value = '正在为你整理当前路径...'
      agentSuggestionLoading.value = false
      agentSuggestionApplying.value = false
      aiProgress.reset()
      return
    }

    const requestSequence = ++learningPathRequestSequence
    loading.value = true
    loadError.value = ''
    selectedNode.value = null
    clearRefreshRetryTimer()

    try {
      const learningPathPayload = normalizeLearningPathPayload(await getLearningPath(Number(courseId)))
      if (!isCurrentLearningPathRequest(requestSequence, courseId, courseStore.courseId)) return

      if (learningPathPayload.needAssessment) {
        needAssessment.value = true
        assessmentHint.value = learningPathPayload.assessmentHint
        generating.value = false
        refreshingPath.value = false
        aiProgress.complete()
        pathNodes.value = []
        agentSuggestion.value = null
        return
      }

      needAssessment.value = false
      assessmentHint.value = learningPathPayload.assessmentHint

      if (learningPathPayload.generating) {
        generating.value = true
        refreshingPath.value = true
        aiProgress.start()
        pathNodes.value = []
        agentSuggestion.value = null
        clearRefreshRetryTimer()
        refreshRetryTimer = setTimeout(() => {
          void loadLearningPath()
        }, 2000)
        return
      }

      generating.value = false
      refreshingPath.value = false
      aiProgress.complete()
      replacePathNodes(learningPathPayload.nodes)
      if (!isCurrentLearningPathRequest(requestSequence, courseId, courseStore.courseId)) return
      await selectDefaultNode(requestSequence, courseId)
      if (!isCurrentLearningPathRequest(requestSequence, courseId, courseStore.courseId)) return
      await loadAgentSuggestion()
    } catch (error) {
      if (!isCurrentLearningPathRequest(requestSequence, courseId, courseStore.courseId)) return
      console.error('获取学习路径失败:', error)
      loadError.value = '加载学习路径失败，请点击重试'
    } finally {
      if (requestSequence === learningPathRequestSequence) {
        loading.value = false
      }
      if (isRefreshingRoute.value && requestSequence === learningPathRequestSequence) {
        refreshingPath.value = false
        await router.replace({ path: '/student/learning-path' })
      }
    }
  }

  function resolveLiveNode(node: LearningPathNodeModel | null): LearningPathNodeModel | null {
    if (!node?.nodeId) return null
    return pathNodes.value.find((pathNode) => pathNode.nodeId === node.nodeId) || null
  }

  function goToAssessment(): void {
    void router.push('/student/assessment')
  }

  function goToAgentLearning(): void {
    void router.push('/student/agent-learning')
  }

  function goToContinue(): void {
    const node = overview.value.continueNode
    if (!node) {
      appMessage.info('当前路径还没有可继续的节点')
      return
    }
    if (node.timelineStatus === 'locked') {
      selectNode(node)
      appMessage.info('当前节点尚未解锁，先查看路径安排。')
      return
    }
    if (node.learningStatus === 'completed' && node.nodeTypeText === 'test') {
      void router.push(buildTaskRoute(node, { viewReport: true }))
      return
    }
    if (node.learningStatus === 'completed') {
      void router.push(buildTaskRoute(node, { review: true }))
      return
    }
    void router.push(buildTaskRoute(node))
  }

  async function startLearning(node: LearningPathNodeModel): Promise<void> {
    try {
      const liveNode = resolveLiveNode(node)
      if (!liveNode) {
        await loadLearningPath()
        appMessage.warning('当前节点已刷新，请重新选择后再操作')
        return
      }
      if (liveNode.timelineStatus === 'locked') {
        appMessage.warning('当前节点尚未解锁，请先完成前置节点')
        return
      }
      await startLearningNode(liveNode.nodeId, courseStore.courseId)
      await router.push(buildTaskRoute(liveNode))
    } catch (error) {
      console.error('开始学习失败:', error)
      appMessage.error('开始学习失败，请稍后重试')
    }
  }

  async function handleCompleteNode(node: LearningPathNodeModel): Promise<void> {
    try {
      await appDialog.confirm('确定要标记此节点为已完成吗？', '完成学习', {
        confirmButtonText: '确认完成',
        cancelButtonText: '取消',
        type: 'success'
      })
      const liveNode = resolveLiveNode(node)
      if (!liveNode) {
        await loadLearningPath()
        appMessage.warning('当前节点已刷新，请重新选择后再操作')
        return
      }
      const shouldRefreshPath = overview.value.remainingNodes <= 1
      if (shouldRefreshPath) {
        refreshingMessage.value = '已完成节点将保留，系统正在为你重排后续路径。'
        refreshingPath.value = true
        aiProgress.start()
      }
      await completePathNode(liveNode.nodeId, courseStore.courseId)
      appMessage.success('恭喜完成学习！')
      await loadLearningPath()
    } catch (error) {
      if (error !== 'cancel') console.error('标记完成失败:', error)
    } finally {
      aiProgress.complete()
      refreshingPath.value = false
      refreshingMessage.value = '正在为你整理当前路径...'
    }
  }

  function reviewNode(node: LearningPathNodeModel): void {
    const liveNode = resolveLiveNode(node)
    if (!liveNode) {
      appMessage.warning('当前节点已刷新，请重新选择')
      return
    }
    void router.push(buildTaskRoute(liveNode, { review: true }))
  }

  function viewTestReport(node: LearningPathNodeModel): void {
    const liveNode = resolveLiveNode(node)
    if (!liveNode) {
      appMessage.warning('当前节点已刷新，请重新选择')
      return
    }
    void router.push(buildTaskRoute(liveNode, { viewReport: true }))
  }

  async function handleSkipNode(node: LearningPathNodeModel): Promise<void> {
    try {
      await appDialog.confirm('确定要跳过此学习节点吗？跳过后可以稍后返回学习。', '提示', {
        confirmButtonText: '确定跳过',
        cancelButtonText: '取消',
        type: 'warning'
      })
      const liveNode = resolveLiveNode(node)
      if (!liveNode) {
        await loadLearningPath()
        appMessage.warning('当前节点已刷新，请重新选择后再操作')
        return
      }

      await skipPathNode(liveNode.nodeId, '', courseStore.courseId)
      appMessage.success('已跳过该节点')
      await loadLearningPath()
    } catch (error) {
      if (error !== 'cancel') console.error('跳过节点失败:', error)
    }
  }

  async function refreshPath(): Promise<void> {
    const courseId = courseStore.courseId
    if (!courseId) return

    if (!pathNodes.value.length) {
      appMessage.info('当前还没有可刷新的路径，系统会直接生成最新路径。')
    } else {
      try {
        await appDialog.confirm(
          `已完成 ${overview.value.completedNodes} 个节点将保留，后续节点会重新规划。`,
          '刷新学习路径',
          {
            confirmButtonText: '继续刷新',
            cancelButtonText: '取消',
            type: 'warning'
          }
        )
      } catch (error) {
        if (error !== 'cancel') console.error('刷新路径确认失败:', error)
        return
      }
    }

    refreshingMessage.value = '系统正在分析画像、图谱关系和资源证据，请稍候。'
    refreshingPath.value = true
    aiProgress.start()
    try {
      const refreshSummary = normalizeLearningPathRefreshSummary(
        await refreshLearningPathWithAI(Number(courseId))
      )
      replacePathNodes(refreshSummary.nodes)
      await selectDefaultNode()
      await loadAgentSuggestion()
      const summaryParts = [
        `保留 ${refreshSummary.preservedCount} 个节点`,
        `新规划 ${refreshSummary.newCount} 个节点`
      ]
      if (refreshSummary.changeSummary.removedCount > 0) {
        summaryParts.push(`替换 ${refreshSummary.changeSummary.removedCount} 个未来节点`)
      }
      appMessage.success(`学习路径已刷新：${summaryParts.join('，')}。`)
    } catch (error) {
      console.error('刷新学习路径失败:', error)
      appMessage.error('刷新失败，请稍后重试')
    } finally {
      aiProgress.complete()
      refreshingPath.value = false
      refreshingMessage.value = '正在为你整理当前路径...'
    }
  }

  async function acceptAgentSuggestion(): Promise<void> {
    const suggestion = visibleAgentSuggestion.value
    const courseId = courseStore.courseId
    if (!suggestion || !courseId || !suggestion.runId) return

    agentSuggestionApplying.value = true
    try {
      const resourceIds = suggestion.bindings
        .map((binding) => binding.resourceId)
        .filter((resourceId): resourceId is number => typeof resourceId === 'number' && Number.isFinite(resourceId))
      const result = await applyGeneratedResourcesToPath(
        Number(courseId),
        Number(suggestion.runId),
        resourceIds.length ? resourceIds : undefined
      )
      replacePathNodes(result.nodes)
      await selectDefaultNode()
      clearDismissedAgentSuggestion(courseId)
      await loadAgentSuggestion()
      appMessage.success('已接受 Agent 绑定建议，路径已更新')
    } catch (error) {
      console.error('应用 Agent 绑定建议失败:', error)
      appMessage.error('应用建议失败，请稍后重试')
    } finally {
      agentSuggestionApplying.value = false
    }
  }

  function dismissAgentSuggestion(): void {
    const suggestion = visibleAgentSuggestion.value
    if (!suggestion?.runId) return
    writeDismissedAgentSuggestion(courseStore.courseId, String(suggestion.runId))
    appMessage.info('已忽略本次 Agent 绑定建议')
  }

  function restoreAgentSuggestion(): void {
    clearDismissedAgentSuggestion(courseStore.courseId)
    void loadAgentSuggestion()
  }

  onMounted(() => {
    if (isRefreshingRoute.value) {
      refreshingMessage.value = '当前路径已刷新，正在同步最新节点状态，请稍候。'
      refreshingPath.value = true
    }
    void loadLearningPath()
  })

  onBeforeUnmount(() => {
    clearRefreshRetryTimer()
  })

  watch(() => courseStore.courseContextKey, () => {
    clearRefreshRetryTimer()
    invalidateLearningPathRequests()
    agentSuggestion.value = null
    pathNodes.value = []
    selectedNode.value = null
    loadError.value = ''
    needAssessment.value = false
    assessmentHint.value = '请先完成初始评测'
    refreshingPath.value = false
    generating.value = false
    refreshingMessage.value = '正在为你整理当前路径...'
    agentSuggestionLoading.value = false
    agentSuggestionApplying.value = false
    aiProgress.reset()
    void loadLearningPath()
  })

  watch(focusedPointId, async () => {
    if (!pathNodes.value.length || loading.value) return
    await selectFocusedNode()
  })

  return {
    acceptAgentSuggestion,
    aiProgressPercentage,
    aiProgressStageText,
    assessmentHint,
    clearDismissedAgentSuggestion,
    completedNodes,
    continueButtonLabel,
    courseStore,
    dismissAgentSuggestion,
    formatDuration,
    goToAssessment,
    goToAgentLearning,
    goToContinue,
    getNodeStatusText,
    getNodeTagType,
    handleCompleteNode,
    handleSkipNode,
    agentSuggestionLoading,
    agentSuggestionApplying,
    isAiProgressRunning,
    loadError,
    loadLearningPath,
    loadAgentSuggestion,
    loading,
    needAssessment,
    overview,
    agentSuggestion,
    pathNodes,
    progressPercent,
    remainingMinutesText,
    refreshPath,
    refreshingDescription: computed(() => {
      if (generating.value) {
        return '路径节点正在生成中，已完成节点会自动保留。'
      }
      if (refreshingPath.value) {
        return `已完成 ${completedNodes.value} 个节点将保留，正在分析画像、图谱和资源。`
      }
      return refreshingMessage.value
    }),
    refreshingPath,
    restoreAgentSuggestion,
    reviewNode,
    selectedNode,
    selectedNodeLabel,
    selectedStage,
    selectNode,
    showRefreshingAnimation,
    stageGroups,
    startLearning,
    timelineRef,
    totalNodes,
    viewTestReport,
    visibleAgentSuggestion
  }
}
