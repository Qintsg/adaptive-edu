/**
 * 学生端考试作答会话状态。
 *
 * :Project: adaptive-edu
 * :File: useExamTaking.ts
 * :Author: Qintsg
 * :Date: 2026-06-14
 */
import { computed, onBeforeUnmount, onMounted, ref, watch, type ComputedRef } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { getExamDetail, getExamDraft, saveExamDraft, submitExam as apiSubmitExam } from '@/api/student/exam'
import { submitNodeExam } from '@/api/student/learning'
import { useAnswerDraft, type AnswerDraftIdentity, type AnswerDraftPayload } from '@/composables/useAnswerDraft'
import { useLeaveConfirm } from '@/composables/useLeaveConfirm'
import { useCourseStore } from '@/stores/course'
import { useUserStore } from '@/stores/user'
import { appDialog, appMessage } from '@/utils/feedback'
import {
  buildDefaultExamInfo,
  buildDraftPayloadFromServer,
  buildExamAnswersDict,
  buildServerDraftPayload,
  buildSubmitConfirmMessage,
  cloneExamAnswer,
  createEmptyAnswer,
  findFirstUnansweredIndex,
  formatDraftTime,
  formatTime,
  isExamAnswerFilled,
  normalizeExamDetail,
  normalizeFeedbackRouteId,
  normalizeIdentifier,
  normalizeServerDraft,
  questionKey,
  type ExamAnswerValue,
  type ExamInfoModel,
  type ExamNavigationItemModel,
  type ExamQuestionModel,
  type ExamServerDraftModel
} from './examTakingModels'

type ServerDraftState = 'idle' | 'syncing' | 'saved' | 'failed'
type DraftCandidateSource = 'local' | 'server'

interface DraftCandidate {
  source: DraftCandidateSource
  payload: AnswerDraftPayload
  savedText: string
  answeredCount: number
}

const SERVER_DRAFT_DELAY_MS = 30000
const WARNING_SECONDS = 300

/**
 * 生成草稿身份中的课程维度。
 *
 * :param courseId: 当前课程 ID。
 * :returns: 草稿课程维度。
 */
function normalizeCourseDraftPart(courseId: unknown): number | string | null {
  const normalizedCourseId = normalizeIdentifier(courseId)
  return normalizedCourseId || 'course'
}

/**
 * 判断草稿是否能匹配当前题目数量。
 *
 * :param draftPayload: 本机或服务端草稿。
 * :param questionCount: 当前试卷题目数。
 * :returns: 是否可恢复。
 */
function isUsableDraft(draftPayload: AnswerDraftPayload | null, questionCount: number): draftPayload is AnswerDraftPayload {
  return Boolean(draftPayload && draftPayload.answers.length === questionCount)
}

/**
 * 构造考试作答页状态。
 *
 * :returns: 页面模板消费的状态和动作。
 */
export function useExamTaking() {
  const router = useRouter()
  const route = useRoute()
  const courseStore = useCourseStore()
  const userStore = useUserStore()

  const loading = ref(true)
  const submitting = ref(false)
  const loadError = ref('')
  const examId = normalizeIdentifier(route.params.examId)
  const nodeId = normalizeIdentifier(route.query.nodeId)
  const examInfo = ref<ExamInfoModel>(buildDefaultExamInfo(examId))
  const remainingTime = ref(0)
  const currentIndex = ref(0)
  const answers = ref<ExamAnswerValue[]>([])
  const markedQuestionIds = ref<Array<number | string>>([])
  const questions = ref<ExamQuestionModel[]>([])
  const submitted = ref(false)
  const draftReady = ref(false)
  const restoredDraftSource = ref<DraftCandidateSource | ''>('')
  const serverDraftState = ref<ServerDraftState>('idle')
  const serverDraftSavedAt = ref('')
  const serverDraftError = ref('')
  let timer: number | null = null
  let serverDraftTimer: number | null = null
  let serverDraftAbortController: AbortController | null = null
  let serverDraftSyncInFlight = false
  let pendingServerDraftSync = false
  let warningShown = false

  const draftIdentity: ComputedRef<AnswerDraftIdentity> = computed(() => ({
    scope: 'exam',
    userId: userStore.userId ?? 'user',
    courseId: normalizeCourseDraftPart(courseStore.courseId),
    assessmentId: examId || 'exam'
  }))

  const draft = useAnswerDraft({
    identity: draftIdentity,
    answers,
    currentIndex,
    markedQuestionIds
  })

  const timeDraftKey = computed(() => `${draft.draftKey.value}:remaining_time`)
  const currentQuestion = computed(() => questions.value[currentIndex.value])
  const isLastQuestion = computed(() => currentIndex.value === questions.value.length - 1)
  const currentAnswer = computed<ExamAnswerValue>({
    get() {
      return answers.value[currentIndex.value] ?? createEmptyAnswer(currentQuestion.value)
    },
    set(value) {
      answers.value[currentIndex.value] = cloneExamAnswer(value)
    }
  })
  const respondedCount = computed(() => answers.value.filter(isExamAnswerFilled).length)
  const progressPercent = computed(() => {
    if (questions.value.length === 0) return 0
    return Math.round((respondedCount.value / questions.value.length) * 100)
  })
  const unansweredIndices = computed(() =>
    questions.value
      .map((question, index) => ({ question, index }))
      .filter(({ index }) => !isAnswered(index))
      .map(({ index }) => index)
  )
  const isTimeWarning = computed(() => remainingTime.value > 0 && remainingTime.value <= WARNING_SECONDS)
  const isCurrentQuestionMarked = computed(() => isMarked(currentQuestion.value))
  const navigationItems = computed<ExamNavigationItemModel[]>(() =>
    questions.value.map((question, index) => ({
      index,
      questionId: question.questionId,
      answered: isAnswered(index),
      current: index === currentIndex.value,
      marked: isMarked(question)
    }))
  )
  const shouldBlockLeave = computed(() =>
    draftReady.value
    && !submitted.value
    && !submitting.value
    && respondedCount.value > 0
  )
  const syncText = computed(() => {
    if (serverDraftState.value === 'syncing') return '云端草稿同步中'
    if (serverDraftState.value === 'saved') {
      const savedText = formatDraftTime(serverDraftSavedAt.value)
      return savedText ? `云端草稿已保存 ${savedText}` : '云端草稿已保存'
    }
    if (serverDraftState.value === 'failed') return '云端草稿同步失败，本机草稿已保存'
    return '本机草稿自动保存'
  })
  const restoreNotice = computed(() => {
    if (restoredDraftSource.value === 'local') return '已恢复本机草稿，计时按上次离开时继续。'
    if (restoredDraftSource.value === 'server') return '已恢复云端草稿，待查标记和剩余时间以本机记录为准。'
    return ''
  })

  useLeaveConfirm({
    shouldBlock: shouldBlockLeave,
    message: '当前作答进度已自动保存为草稿，离开后可以回来继续。确定离开吗？'
  })

  watch(
    [answers, currentIndex, markedQuestionIds],
    () => {
      if (!draftReady.value || submitted.value || submitting.value) return
      scheduleServerDraftSync()
    },
    { deep: true }
  )

  watch(remainingTime, (timeLeft) => {
    if (!draftReady.value || submitted.value || timeLeft <= 0) return
    if (timeLeft % 5 === 0) {
      localStorage.setItem(timeDraftKey.value, String(timeLeft))
    }
  })

  /**
   * 判断指定题目是否已答。
   *
   * :param index: 题目序号。
   * :returns: 是否已答。
   */
  function isAnswered(index: number): boolean {
    return isExamAnswerFilled(answers.value[index])
  }

  /**
   * 判断指定题目是否已标记待查。
   *
   * :param question: 题目模型。
   * :returns: 是否已标记。
   */
  function isMarked(question: ExamQuestionModel | undefined): boolean {
    const key = questionKey(question)
    return Boolean(key && markedQuestionIds.value.some(item => String(item) === key))
  }

  /**
   * 初始化空答案数组。
   *
   * :returns: 无返回值。
   */
  function initializeAnswers(): void {
    answers.value = questions.value.map(question => createEmptyAnswer(question))
    currentIndex.value = 0
    markedQuestionIds.value = []
  }

  /**
   * 读取服务端草稿。
   *
   * :returns: 规范化后的服务端草稿。
   */
  async function loadServerDraft(): Promise<ExamServerDraftModel | null> {
    try {
      return normalizeServerDraft(await getExamDraft(examInfo.value.examId))
    } catch (error) {
      console.warn('读取云端草稿失败:', error)
      serverDraftState.value = 'failed'
      serverDraftError.value = '读取云端草稿失败'
      return null
    }
  }

  /**
   * 构建可恢复草稿候选。
   *
   * :param serverDraft: 服务端草稿。
   * :returns: 候选草稿列表。
   */
  function buildDraftCandidates(serverDraft: ExamServerDraftModel | null): DraftCandidate[] {
    const candidates: DraftCandidate[] = []
    const localDraft = draft.loadDraft()
    if (isUsableDraft(localDraft, questions.value.length)) {
      candidates.push({
        source: 'local',
        payload: localDraft,
        savedText: localDraft.updatedAt ? new Date(localDraft.updatedAt).toLocaleString('zh-CN') : '',
        answeredCount: localDraft.answers.filter(isExamAnswerFilled).length
      })
    }

    const serverPayload = serverDraft ? buildDraftPayloadFromServer(questions.value, serverDraft) : null
    if (isUsableDraft(serverPayload, questions.value.length)) {
      candidates.push({
        source: 'server',
        payload: serverPayload,
        savedText: formatDraftTime(serverDraft?.savedAt ?? ''),
        answeredCount: serverPayload.answers.filter(isExamAnswerFilled).length
      })
    }

    return candidates.sort((left, right) => right.payload.updatedAt - left.payload.updatedAt)
  }

  /**
   * 提示用户恢复最佳草稿。
   *
   * :param serverDraft: 服务端草稿。
   * :returns: 无返回值。
   */
  async function promptRestoreDraft(serverDraft: ExamServerDraftModel | null): Promise<void> {
    const candidates = buildDraftCandidates(serverDraft)
    if (candidates.length === 0) {
      draftReady.value = true
      draft.enableAutosave()
      return
    }

    const candidate = candidates[0]
    const sourceText = candidate.source === 'local' ? '本机' : '云端'
    const savedText = candidate.savedText ? `，保存于 ${candidate.savedText}` : ''
    try {
      await appDialog.confirm(
        `检测到${sourceText}未提交草稿${savedText}，已答 ${candidate.answeredCount} 道题。是否恢复？`,
        '恢复作答草稿',
        { confirmButtonText: '恢复进度', cancelButtonText: '重新开始', type: 'info' }
      )
      answers.value = candidate.payload.answers.map(cloneExamAnswer)
      currentIndex.value = Math.min(
        Math.max(0, candidate.payload.currentIndex || findFirstUnansweredIndex(candidate.payload.answers)),
        Math.max(questions.value.length - 1, 0)
      )
      markedQuestionIds.value = [...candidate.payload.markedQuestionIds]
      restoredDraftSource.value = candidate.source
      restoreRemainingTime(candidate.source)
      appMessage.success('已恢复作答进度')
    } catch {
      if (candidate.source === 'local') draft.clearDraft()
      restoredDraftSource.value = ''
    } finally {
      draftReady.value = true
      draft.enableAutosave()
    }
  }

  /**
   * 恢复本机保存的剩余时间。
   *
   * :param source: 恢复来源。
   * :returns: 无返回值。
   */
  function restoreRemainingTime(source: DraftCandidateSource): void {
    if (source !== 'local') return
    const savedTime = Number(localStorage.getItem(timeDraftKey.value))
    if (Number.isFinite(savedTime) && savedTime > 0 && savedTime < remainingTime.value) {
      remainingTime.value = savedTime
    }
  }

  /**
   * 加载考试详情和草稿。
   *
   * :returns: 无返回值。
   */
  async function loadExamData(): Promise<void> {
    loading.value = true
    loadError.value = ''
    draftReady.value = false
    try {
      if (!examId) throw new Error('missing-exam-id')

      const examDetail = normalizeExamDetail(await getExamDetail(examId), examId)
      examInfo.value = {
        examId: examDetail.examId,
        titleText: examDetail.titleText,
        durationMinutes: examDetail.durationMinutes
      }
      questions.value = examDetail.questions
      remainingTime.value = examInfo.value.durationMinutes * 60
      initializeAnswers()
      const serverDraft = await loadServerDraft()
      await promptRestoreDraft(serverDraft)
      startTimer()
    } catch (error) {
      console.error('加载考试数据失败:', error)
      loadError.value = '加载作业数据失败，请返回重试'
      appMessage.error('加载作业数据失败，请刷新重试')
    } finally {
      loading.value = false
    }
  }

  /**
   * 启动倒计时。
   *
   * :returns: 无返回值。
   */
  function startTimer(): void {
    if (timer) window.clearInterval(timer)

    timer = window.setInterval(() => {
      if (remainingTime.value > 0) {
        remainingTime.value -= 1
        if (remainingTime.value <= 0) {
          handleTimeExpired()
          return
        }
        if (remainingTime.value === WARNING_SECONDS && !warningShown) {
          warningShown = true
          appMessage.warning('距离交卷还有 5 分钟，请检查未答和待查题目')
        }
        return
      }

      handleTimeExpired()
    }, 1000)
  }

  /**
   * 处理倒计时耗尽。
   *
   * :returns: 无返回值。
   */
  function handleTimeExpired(): void {
    if (timer) {
      window.clearInterval(timer)
      timer = null
    }
    if (submitted.value || submitting.value) return
    appMessage.warning('作答时间到，系统正在自动交卷...')
    void forceSubmitExam()
  }

  /**
   * 清理草稿和计时状态。
   *
   * :returns: 无返回值。
   */
  function clearProgress(): void {
    submitted.value = true
    draft.clearDraft()
    localStorage.removeItem(timeDraftKey.value)
    clearServerDraftTimer()
  }

  /**
   * 跳到上一题。
   *
   * :returns: 无返回值。
   */
  function prevQuestion(): void {
    goToQuestion(currentIndex.value - 1)
  }

  /**
   * 跳到下一题或进入提交确认。
   *
   * :returns: 无返回值。
   */
  function nextQuestion(): void {
    if (isLastQuestion.value) {
      void submitExam()
      return
    }
    goToQuestion(currentIndex.value + 1)
  }

  /**
   * 跳转到指定题目。
   *
   * :param index: 题目序号。
   * :returns: 无返回值。
   */
  function goToQuestion(index: number): void {
    if (index < 0 || index >= questions.value.length) return
    currentIndex.value = index
  }

  /**
   * 切换当前题待查标记。
   *
   * :returns: 无返回值。
   */
  function toggleCurrentMark(): void {
    const key = questionKey(currentQuestion.value)
    if (!key) return
    markedQuestionIds.value = isCurrentQuestionMarked.value
      ? markedQuestionIds.value.filter(item => String(item) !== key)
      : [...markedQuestionIds.value, key]
  }

  /**
   * 安排云端草稿同步。
   *
   * :returns: 无返回值。
   */
  function scheduleServerDraftSync(): void {
    if (serverDraftTimer || questions.value.length === 0 || submitted.value || submitting.value) return
    serverDraftTimer = window.setTimeout(() => {
      void syncServerDraft()
    }, SERVER_DRAFT_DELAY_MS)
  }

  /**
   * 清理云端草稿同步定时器。
   *
   * :returns: 无返回值。
   */
  function clearServerDraftTimer(): void {
    if (!serverDraftTimer) return
    window.clearTimeout(serverDraftTimer)
    serverDraftTimer = null
  }

  /**
   * 中止已发出的云端草稿请求。
   *
   * :returns: 无返回值。
   */
  function abortServerDraftSync(): void {
    pendingServerDraftSync = false
    if (!serverDraftAbortController) return
    serverDraftAbortController.abort()
    serverDraftAbortController = null
  }

  /**
   * 同步云端草稿。
   *
   * :returns: 无返回值。
   */
  async function syncServerDraft(): Promise<void> {
    clearServerDraftTimer()
    if (!examInfo.value.examId || submitted.value || submitting.value || questions.value.length === 0) return
    if (serverDraftSyncInFlight) {
      pendingServerDraftSync = true
      return
    }

    serverDraftSyncInFlight = true
    pendingServerDraftSync = false
    serverDraftState.value = 'syncing'
    serverDraftError.value = ''
    const abortController = new AbortController()
    serverDraftAbortController = abortController
    const draftAnswers = buildServerDraftPayload(questions.value, answers.value)
    const draftCurrentIndex = currentIndex.value
    const draftMarkedQuestionIds = [...markedQuestionIds.value]
    const draftRemainingTime = remainingTime.value
    try {
      const result = await saveExamDraft(examInfo.value.examId, {
        answers: draftAnswers,
        current_index: draftCurrentIndex,
        marked_question_ids: draftMarkedQuestionIds,
        remaining_time_seconds: draftRemainingTime
      }, {
        signal: abortController.signal
      })
      const resultPayload = normalizeServerDraft({
        has_draft: true,
        answers: draftAnswers,
        answer_count: result?.answer_count,
        saved_at: result?.saved_at
      })
      serverDraftSavedAt.value = resultPayload.savedAt || new Date().toISOString()
      serverDraftState.value = 'saved'
    } catch (error) {
      if (abortController.signal.aborted) return
      console.warn('云端草稿同步失败:', error)
      serverDraftState.value = 'failed'
      serverDraftError.value = '云端草稿同步失败'
    } finally {
      if (serverDraftAbortController === abortController) {
        serverDraftAbortController = null
      }
      serverDraftSyncInFlight = false
      if (pendingServerDraftSync && !submitted.value && !submitting.value) {
        pendingServerDraftSync = false
        void syncServerDraft()
      }
    }
  }

  /**
   * 跳转到反馈报告页。
   *
   * :param payload: 提交接口返回数据。
   * :returns: 无返回值。
   */
  async function navigateToFeedback(payload: unknown = {}): Promise<void> {
    const feedbackId = normalizeFeedbackRouteId(payload, examInfo.value.examId)
    if (timer) {
      window.clearInterval(timer)
      timer = null
    }
    await router.replace({
      name: 'FeedbackReport',
      params: { reportId: String(feedbackId) }
    })
  }

  /**
   * 提交当前答案。
   *
   * :returns: 后端提交结果。
   */
  async function submitCurrentAnswers(): Promise<unknown> {
    clearServerDraftTimer()
    abortServerDraftSync()
    const submitData = {
      answers: buildExamAnswersDict(questions.value, answers.value),
      course_id: courseStore.courseId,
      duration: Math.max(0, examInfo.value.durationMinutes * 60 - remainingTime.value)
    }
    const result = await apiSubmitExam(examInfo.value.examId, submitData)

    if (nodeId) {
      try {
        await submitNodeExam(nodeId, examInfo.value.examId, submitData)
      } catch (error) {
        console.warn('节点测验状态更新失败:', error)
      }
    }

    clearProgress()
    return result
  }

  /**
   * 弹出提交确认并提交。
   *
   * :returns: 无返回值。
   */
  async function submitExam(): Promise<void> {
    try {
      await appDialog.confirm(
        buildSubmitConfirmMessage(questions.value.length, respondedCount.value, unansweredIndices.value),
        '提交确认',
        {
          confirmButtonText: '确定提交',
          cancelButtonText: '检查一下',
          type: unansweredIndices.value.length > 0 ? 'warning' : 'info'
        }
      )

      submitting.value = true
      const result = await submitCurrentAnswers()
      appMessage.success('作业提交成功！')
      await navigateToFeedback(result)
    } catch (error) {
      if (error !== 'cancel') {
        console.error('提交失败:', error)
        appMessage.error('提交失败，请重试')
      }
    } finally {
      submitting.value = false
    }
  }

  /**
   * 倒计时结束后强制提交。
   *
   * :returns: 无返回值。
   */
  async function forceSubmitExam(): Promise<void> {
    submitting.value = true
    try {
      const result = await submitCurrentAnswers()
      appMessage.success('作业已自动交卷！')
      await navigateToFeedback(result)
    } catch (error) {
      console.error('自动交卷失败:', error)
      appMessage.error('自动交卷失败，请联系老师')
    } finally {
      submitting.value = false
    }
  }

  onMounted(() => {
    void loadExamData()
  })

  onBeforeUnmount(() => {
    if (!submitted.value && draftReady.value) {
      void syncServerDraft()
    }
    if (timer) window.clearInterval(timer)
    clearServerDraftTimer()
  })

  return {
    answers,
    currentAnswer,
    currentIndex,
    currentQuestion,
    examInfo,
    formatTime,
    goToQuestion,
    isCurrentQuestionMarked,
    isLastQuestion,
    isTimeWarning,
    loadError,
    loadExamData,
    loading,
    navigationItems,
    nextQuestion,
    prevQuestion,
    progressPercent,
    questions,
    remainingTime,
    respondedCount,
    restoreNotice,
    serverDraftError,
    serverDraftState,
    submitExam,
    submitting,
    syncText,
    toggleCurrentMark,
    unansweredIndices
  }
}
