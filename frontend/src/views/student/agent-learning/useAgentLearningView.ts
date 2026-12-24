/**
 * 学生端 A3 个性化智能体页面状态与交互。
 *
 * :Project: adaptive-edu
 * :File: useAgentLearningView.ts
 * :Author: Qintsg
 * :Date: 2026-11-05
 */
import { computed, onMounted, reactive, ref, watch, type ComputedRef, type Ref } from 'vue'
import { useRouter } from 'vue-router'

import { extractApiErrorMessage } from '@/api'
import {
  applyGeneratedResourcesToPath,
  completeAgentRun,
  listAITasks,
  getAgentEffectSummary,
  listGeneratedResources,
  runPersistentAITask,
  submitGeneratedResourceFeedback,
  submitProfileDialog,
  type AgentPathBindingSuggestion,
  type AgentQualityReport,
  type AITaskRecord,
  type AgentResourceType,
  type EffectSummary,
  type GeneratedLearningResource,
  type LearningPackageResult,
  type ResourceFeedbackRequest
} from '@/api/student/agent'
import { useAIStreamTask, type AIStreamTaskEvent } from '@/composables/useAIStreamTask'
import { useCourseStore } from '@/stores/course'
import { appMessage } from '@/utils/feedback'

import {
  formatAgentQualityScore,
  getAgentQualityStatusText,
  getAgentQualityTagType,
  normalizeAgentEffectSummary,
  normalizeAgentLearningResourceQualityReports,
  type AgentLearningRecentFeedbackItem,
  type AgentLearningResourceQualityReport,
  type AgentLearningUpdateSummary
} from './agentLearningModels'

export interface UseAgentLearningViewReturn {
  applyToPath: () => Promise<void>
  applyingPath: Ref<boolean>
  canGenerate: ComputedRef<boolean>
  courseStore: ReturnType<typeof useCourseStore>
  currentCourseId: ComputedRef<number | null>
  currentCourseName: ComputedRef<string>
  effectSummary: ComputedRef<ReturnType<typeof normalizeAgentEffectSummary>>
  evidenceVisible: Ref<boolean>
  existingLoading: Ref<boolean>
  extractProfile: () => Promise<void>
  feedbackLoading: Ref<boolean>
  feedbackVisible: Ref<boolean>
  form: {
    profileMessage: string
    profile: Record<string, unknown>
    resourceTypes: AgentResourceType[]
    target: string
  }
  generatePackage: () => Promise<void>
  jumpToKnowledgePoint: (pointId: number | null | undefined, pointName?: string) => void
  jumpToResourceList: (resourceId?: number | null, keyword?: string) => void
  loadEffectSummary: () => Promise<void>
  loadExistingResources: () => Promise<void>
  loadingPackage: Ref<boolean>
  markRunComplete: () => Promise<void>
  missingSlots: Ref<string[]>
  nextProfileQuestion: Ref<string>
  packageResult: Ref<LearningPackageResult | null>
  packageTaskEvents: Ref<AIStreamTaskEvent[]>
  packageTaskMode: ComputedRef<string>
  restoredTask: Ref<AITaskRecord | null>
  pathBindings: ComputedRef<AgentPathBindingSuggestion[]>
  profileFields: ComputedRef<Array<[string, unknown]>>
  qualityReport: ComputedRef<AgentQualityReport | null>
  qualityResourceReports: ComputedRef<AgentLearningResourceQualityReport[]>
  qualityScoreText: ComputedRef<string>
  qualityStatusText: ComputedRef<string>
  qualityStatusType: ComputedRef<'default' | 'info' | 'success' | 'warning' | 'error'>
  recentFeedback: ComputedRef<AgentLearningRecentFeedbackItem[]>
  resources: ComputedRef<GeneratedLearningResource[]>
  selectedEvidenceResource: Ref<GeneratedLearningResource | null>
  selectedFeedbackResource: Ref<GeneratedLearningResource | null>
  showEvidence: (resource: GeneratedLearningResource) => void
  showFeedback: (resource: GeneratedLearningResource) => void
  submitFeedback: (resourceId: number, payload: ResourceFeedbackRequest) => Promise<void>
  updateSummary: ComputedRef<AgentLearningUpdateSummary>
  warnings: ComputedRef<string[]>
}

const DEFAULT_PROFILE_MESSAGE = '我是软件专业学生，想两周内掌握 Spark SQL，但 HDFS 和 MapReduce 基础不太好，喜欢视频、案例和练习。'
const DEFAULT_TARGET = '补齐 Spark SQL 查询、DataFrame 操作和项目实操能力'
const DEFAULT_RESOURCE_TYPES: AgentResourceType[] = ['explanation', 'mindmap', 'quiz', 'reading', 'coding_case']

/**
 * 创建页面默认状态。
 *
 * :returns: 默认表单状态。
 */
function createDefaultFormState(): {
  profileMessage: string
  profile: Record<string, unknown>
  resourceTypes: AgentResourceType[]
  target: string
} {
  return {
    profileMessage: DEFAULT_PROFILE_MESSAGE,
    target: DEFAULT_TARGET,
    resourceTypes: [...DEFAULT_RESOURCE_TYPES],
    profile: {}
  }
}

/**
 * 学生端 A3 个性化智能体页面状态与交互。
 *
 * :returns: 页面状态与操作。
 */
export function useAgentLearningView(): UseAgentLearningViewReturn {
  const router = useRouter()
  const courseStore = useCourseStore()

  const loadingPackage = ref(false)
  const applyingPath = ref(false)
  const feedbackLoading = ref(false)
  const existingLoading = ref(false)
  const packageResult = ref<LearningPackageResult | null>(null)
  const existingResources = ref<GeneratedLearningResource[]>([])
  const selectedEvidenceResource = ref<GeneratedLearningResource | null>(null)
  const selectedFeedbackResource = ref<GeneratedLearningResource | null>(null)
  const evidenceVisible = ref(false)
  const feedbackVisible = ref(false)
  const effectSummary = ref<EffectSummary | null>(null)
  const isBootstrapped = ref(false)
  const missingSlots = ref<string[]>([])
  const nextProfileQuestion = ref('')
  const packageTaskEvents = ref<AIStreamTaskEvent[]>([])
  const restoredTask = ref<AITaskRecord | null>(null)
  const aiTask = useAIStreamTask()

  const form = reactive(createDefaultFormState())

  const currentCourseId = computed(() => courseStore.courseId)
  const currentCourseName = computed(() => courseStore.courseName || '未选择')
  const resources = computed(() => packageResult.value?.resources || existingResources.value)
  const warnings = computed(() => packageResult.value?.warnings || [])
  const qualityReport = computed(() => packageResult.value?.quality_report || null)
  const qualityScoreText = computed(() => formatAgentQualityScore(qualityReport.value?.score ?? 0))
  const qualityStatusType = computed(() => getAgentQualityTagType(qualityReport.value?.status))
  const qualityStatusText = computed(() => getAgentQualityStatusText(qualityReport.value?.status))
  const qualityResourceReports = computed(() => normalizeAgentLearningResourceQualityReports(qualityReport.value?.resources || []))
  const canGenerate = computed(() => Boolean(currentCourseId.value && form.target.trim()))
  const profileFields = computed(() => Object.entries(form.profile).filter(([, value]) => value))
  const pathBindings = computed(() => packageResult.value?.path_suggestion.suggested_bindings || [])
  const normalizedEffectSummary = computed(() => normalizeAgentEffectSummary(effectSummary.value))
  const recentFeedback = computed(() => normalizedEffectSummary.value.recent_feedback)
  const updateSummary = computed(() => normalizedEffectSummary.value.update_summary)
  const packageTaskMode = computed(() => aiTask.mode.value)

  /**
   * 清空运行结果侧状态。
   *
   * :returns: 无返回值。
   */
  function resetRunState(): void {
    packageResult.value = null
    packageTaskEvents.value = []
    restoredTask.value = null
    selectedEvidenceResource.value = null
    selectedFeedbackResource.value = null
    evidenceVisible.value = false
    feedbackVisible.value = false
    effectSummary.value = null
  }

  /**
   * 清空课程相关资源缓存。
   *
   * :returns: 无返回值。
   */
  function resetCourseCache(): void {
    existingResources.value = []
    form.profile = {}
    missingSlots.value = []
    nextProfileQuestion.value = ''
    resetRunState()
  }

  /**
   * 确保当前已选择课程。
   *
   * :returns: 是否可继续。
   */
  function ensureCourseSelected(): boolean {
    if (!currentCourseId.value) {
      appMessage.warning('请先选择课程')
      return false
    }
    return true
  }

  /**
   * 加载课程下已生成资源。
   *
   * :returns: 无返回值。
   */
  async function loadExistingResources(): Promise<void> {
    if (!currentCourseId.value) {
      existingResources.value = []
      return
    }
    existingLoading.value = true
    try {
      const result = await listGeneratedResources(currentCourseId.value, 12)
      existingResources.value = result.resources
    } catch (error) {
      existingResources.value = []
      console.error('加载生成资源失败:', error)
    } finally {
      existingLoading.value = false
    }
  }

  /**
   * 加载效果摘要。
   *
   * :returns: 无返回值。
   */
  async function loadEffectSummary(): Promise<void> {
    if (!currentCourseId.value) {
      effectSummary.value = null
      return
    }
    try {
      effectSummary.value = await getAgentEffectSummary(currentCourseId.value)
    } catch (error) {
      effectSummary.value = null
      console.error('加载效果摘要失败:', error)
    }
  }

  /**
   * 从持久化任务中恢复最近一次学习包结果。
   *
   * :returns: 无返回值。
   */
  async function restoreLatestLearningPackageTask(): Promise<void> {
    if (!currentCourseId.value || packageResult.value) return
    try {
      const result = await listAITasks({
        course_id: currentCourseId.value,
        task_type: 'learning_package',
        limit: 1
      })
      const latestTask = result.tasks[0] || null
      restoredTask.value = latestTask
      if (!latestTask) return
      packageTaskEvents.value = latestTask.progress_events || []
      if (latestTask.status === 'completed' && latestTask.result) {
        packageResult.value = latestTask.result as unknown as LearningPackageResult
      }
    } catch (error) {
      restoredTask.value = null
      console.error('恢复 AI 任务失败:', error)
    }
  }

  /**
   * 抽取画像。
   *
   * :returns: 无返回值。
   */
  async function extractProfile(): Promise<void> {
    if (!ensureCourseSelected()) return
    const message = form.profileMessage.trim()
    if (!message) {
      appMessage.warning('请输入画像描述')
      return
    }

    try {
      const result = await submitProfileDialog(currentCourseId.value as number, message)
      form.profile = result.profile
      missingSlots.value = result.missing_slots || []
      nextProfileQuestion.value = result.next_question || ''
      appMessage.success(result.next_question ? `画像已更新：${result.next_question}` : '画像已更新')
    } catch (error) {
      appMessage.error(extractApiErrorMessage(error, '画像抽取失败'))
    }
  }

  /**
   * 生成资源包。
   *
   * :returns: 无返回值。
   */
  async function generatePackage(): Promise<void> {
    if (!ensureCourseSelected() || !canGenerate.value) {
      if (currentCourseId.value) {
        appMessage.warning('请先填写学习目标')
      }
      return
    }

    loadingPackage.value = true
    try {
      if (!profileFields.value.length && form.profileMessage.trim()) {
        const profileResult = await submitProfileDialog(currentCourseId.value as number, form.profileMessage.trim())
        form.profile = profileResult.profile
        missingSlots.value = profileResult.missing_slots || []
        nextProfileQuestion.value = profileResult.next_question || ''
      }

      const taskParams = {
        course_id: currentCourseId.value as number,
        target: form.target.trim(),
        profile: form.profile,
        resource_types: form.resourceTypes
      }
      packageTaskEvents.value = []
      packageResult.value = await aiTask.runTask<LearningPackageResult>({
        taskType: 'learning_package',
        params: taskParams,
        options: {
          fallback: async (params, config) => {
            const taskRun = await runPersistentAITask<LearningPackageResult>('learning_package', params, config)
            restoredTask.value = taskRun.task
            return taskRun.result
          },
          onStage: (event) => {
            packageTaskEvents.value = [...packageTaskEvents.value, event]
          },
          onProgress: (event) => {
            packageTaskEvents.value = [...packageTaskEvents.value, event]
          },
          timeoutMs: 120000
        }
      })
      packageTaskEvents.value = packageResult.value.progress_events?.length
        ? packageResult.value.progress_events
        : [...aiTask.events.value]
      restoredTask.value = restoredTask.value || (aiTask.taskId.value
        ? {
            task_id: aiTask.taskId.value,
            task_type: 'learning_package',
            status: packageResult.value.status,
            transport: packageTaskMode.value === 'http_fallback' ? 'http' : 'websocket',
            params: taskParams,
            progress_events: packageTaskEvents.value,
            result: packageResult.value as unknown as Record<string, unknown>,
            error_message: '',
            error_code: ''
          }
        : null)
      existingResources.value = []
      await loadEffectSummary()
      appMessage.success(packageTaskMode.value === 'http_fallback' ? '学习资源包已生成（HTTP 保底）' : '学习资源包已生成')
    } catch (error) {
      appMessage.error(extractApiErrorMessage(error, '学习资源包生成失败'))
    } finally {
    loadingPackage.value = false
    }
  }

  /**
   * 应用到学习路径。
   *
   * :returns: 无返回值。
   */
  async function applyToPath(): Promise<void> {
    if (!currentCourseId.value || !packageResult.value) return

    applyingPath.value = true
    try {
      const result = await applyGeneratedResourcesToPath(currentCourseId.value, packageResult.value.run_id)
      if (result.warnings.length) {
        appMessage.warning(result.warnings[0])
      } else {
        appMessage.success('已应用到学习路径')
      }
      await loadEffectSummary()
    } catch (error) {
      appMessage.error(extractApiErrorMessage(error, '应用到路径失败'))
    } finally {
      applyingPath.value = false
    }
  }

  /**
   * 标记本次运行完成。
   *
   * :returns: 无返回值。
   */
  async function markRunComplete(): Promise<void> {
    if (!currentCourseId.value || !packageResult.value) return
    try {
      const result = await completeAgentRun(currentCourseId.value, packageResult.value.run_id)
      packageResult.value = packageResult.value ? { ...packageResult.value, status: result.status } : packageResult.value
      await loadEffectSummary()
      appMessage.success('本次智能体学习已收口')
    } catch (error) {
      appMessage.error(extractApiErrorMessage(error, '运行收口失败'))
    }
  }

  /**
   * 打开证据抽屉。
   *
   * :param resource: 目标资源。
   * :returns: 无返回值。
   */
  function showEvidence(resource: GeneratedLearningResource): void {
    selectedEvidenceResource.value = resource
    evidenceVisible.value = true
  }

  /**
   * 打开反馈抽屉。
   *
   * :param resource: 目标资源。
   * :returns: 无返回值。
   */
  function showFeedback(resource: GeneratedLearningResource): void {
    selectedFeedbackResource.value = resource
    feedbackVisible.value = true
  }

  /**
   * 提交资源反馈。
   *
   * :param resourceId: 资源 ID。
   * :param payload: 反馈内容。
   * :returns: 无返回值。
   */
  async function submitFeedback(resourceId: number, payload: ResourceFeedbackRequest): Promise<void> {
    feedbackLoading.value = true
    try {
      await submitGeneratedResourceFeedback(resourceId, payload)
      feedbackVisible.value = false
      await loadEffectSummary()
      appMessage.success('学习反馈已记录')
    } catch (error) {
      appMessage.error(extractApiErrorMessage(error, '反馈提交失败'))
    } finally {
      feedbackLoading.value = false
    }
  }

  /**
   * 跳转到知识图谱页面。
   *
   * :param pointId: 知识点 ID。
   * :param pointName: 知识点名称。
   * :returns: 无返回值。
   */
  function jumpToKnowledgePoint(pointId: number | null | undefined, pointName = ''): void {
    if (!pointId || !Number.isFinite(pointId)) return
    void router.push({
      path: '/student/knowledge-map',
      query: {
        pointId: String(pointId),
        keyword: pointName
      }
    })
  }

  /**
   * 跳转到课程资源页。
   *
   * :param resourceId: 资源 ID。
   * :param keyword: 资源关键词。
   * :returns: 无返回值。
   */
  function jumpToResourceList(resourceId?: number | null, keyword = ''): void {
    void router.push({
      path: '/student/resources',
      query: {
        ...(resourceId ? { resource_id: String(resourceId) } : {}),
        ...(keyword ? { keyword } : {})
      }
    })
  }

  onMounted(async () => {
    courseStore.init()
    if (!currentCourseId.value) {
      await courseStore.fetchCourses()
    }
    await Promise.all([loadExistingResources(), loadEffectSummary(), restoreLatestLearningPackageTask()])
    isBootstrapped.value = true
  })

  watch(
    () => `${courseStore.courseId ?? ''}:${courseStore.classId ?? ''}`,
    async () => {
      if (!isBootstrapped.value) return
      resetCourseCache()
      await Promise.all([loadExistingResources(), loadEffectSummary(), restoreLatestLearningPackageTask()])
    }
  )

  return {
    applyToPath,
    applyingPath,
    canGenerate,
    courseStore,
    currentCourseId,
    currentCourseName,
    effectSummary: normalizedEffectSummary,
    evidenceVisible,
    existingLoading,
    extractProfile,
    feedbackLoading,
    feedbackVisible,
    form,
    generatePackage,
    jumpToKnowledgePoint,
    jumpToResourceList,
    loadEffectSummary,
    loadExistingResources,
    loadingPackage,
    markRunComplete,
    missingSlots,
    nextProfileQuestion,
    packageResult,
    packageTaskEvents,
    packageTaskMode,
    restoredTask,
    pathBindings,
    profileFields,
    qualityReport,
    qualityResourceReports,
    qualityScoreText,
    qualityStatusText,
    qualityStatusType,
    recentFeedback,
    resources,
    selectedEvidenceResource,
    selectedFeedbackResource,
    showEvidence,
    showFeedback,
    submitFeedback,
    updateSummary,
    warnings
  }
}
