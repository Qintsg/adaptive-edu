/**
 * 学生测评作答会话状态。
 *
 * :Project: adaptive-edu
 * :File: useAssessmentSession.ts
 * :Author: Qintsg
 * :Date: 2026-06-13
 */
import { computed, onBeforeUnmount, onMounted, ref, watch, type ComputedRef, type Ref } from 'vue'

import { useAnswerDraft, type AnswerDraftIdentity, type AnswerDraftValue } from '@/composables/useAnswerDraft'
import { useLeaveConfirm } from '@/composables/useLeaveConfirm'
import { appDialog, appMessage } from '@/utils/feedback'

export interface AssessmentQuestionBase {
  id: number | string | null
}

export type AssessmentAnswer = AnswerDraftValue

export interface UseAssessmentSessionOptions<TQuestion extends AssessmentQuestionBase> {
  scope: string
  userId: ComputedRef<number | string | null | undefined>
  courseId: ComputedRef<number | string | null | undefined>
  assessmentId: Ref<number | string | null>
  questions: Ref<TQuestion[]>
  defaultAnswerForQuestion: (question: TQuestion | undefined) => AssessmentAnswer
  isAnswerFilled: (answer: AssessmentAnswer, question: TQuestion | undefined) => boolean
  restoreMessage?: string
}

/**
 * 复制答案，避免数组答案被引用共享。
 *
 * :param answer: 原始答案。
 * :returns: 可写答案副本。
 */
function cloneAnswer(answer: AssessmentAnswer): AssessmentAnswer {
  return Array.isArray(answer) ? [...answer] : answer
}

/**
 * 把题目 ID 转成稳定字符串。
 *
 * :param id: 题目 ID。
 * :returns: 字符串 ID。
 */
function questionIdKey(id: number | string | null | undefined): string {
  return String(id ?? '')
}

/**
 * 管理单次测评作答状态。
 *
 * :param options: 会话配置。
 * :returns: 作答会话状态与动作。
 */
export function useAssessmentSession<TQuestion extends AssessmentQuestionBase>(
  options: UseAssessmentSessionOptions<TQuestion>
) {
  const currentIndex = ref(0)
  const currentAnswer = ref<AssessmentAnswer>('')
  const answers = ref<AssessmentAnswer[]>([])
  const markedQuestionIds = ref<Array<number | string>>([])
  const submitted = ref(false)
  const draftReady = ref(false)

  const currentQuestion = computed(() => options.questions.value[currentIndex.value])
  const isLastQuestion = computed(() => currentIndex.value === options.questions.value.length - 1)
  const draftIdentity = computed<AnswerDraftIdentity>(() => ({
    scope: options.scope,
    userId: options.userId.value,
    courseId: options.courseId.value,
    assessmentId: options.assessmentId.value ?? options.scope
  }))

  const draft = useAnswerDraft({
    identity: draftIdentity,
    answers,
    currentIndex,
    markedQuestionIds
  })

  const answeredCount = computed(() =>
    options.questions.value.filter((question, index) => isQuestionAnswered(index, question)).length
  )
  const progressPercent = computed(() => {
    if (options.questions.value.length === 0) return 0
    return Math.round((answeredCount.value / options.questions.value.length) * 100)
  })
  const unansweredIndices = computed(() =>
    options.questions.value
      .map((question, index) => ({ question, index }))
      .filter(({ question, index }) => !isQuestionAnswered(index, question))
      .map(({ index }) => index)
  )
  const navigationItems = computed(() =>
    options.questions.value.map((question, index) => ({
      index,
      answered: isQuestionAnswered(index, question),
      marked: isQuestionMarked(question)
    }))
  )
  const shouldBlockLeave = computed(() =>
    draftReady.value
    && !submitted.value
    && answeredCount.value > 0
  )

  useLeaveConfirm({
    shouldBlock: shouldBlockLeave,
    message: '当前作答已自动保存为草稿，离开后可以回来继续。确定离开吗？'
  })

  /**
   * 判断指定答案是否已填写。
   *
   * :param index: 题目序号。
   * :param question: 题目对象。
   * :returns: 是否已作答。
   */
  function isQuestionAnswered(index: number, question = options.questions.value[index]): boolean {
    return options.isAnswerFilled(answers.value[index], question)
  }

  /**
   * 判断题目是否已标记。
   *
   * :param question: 题目对象。
   * :returns: 是否已标记。
   */
  function isQuestionMarked(question: TQuestion): boolean {
    const key = questionIdKey(question.id)
    return markedQuestionIds.value.some(item => questionIdKey(item) === key)
  }

  /**
   * 保存当前题答案。
   *
   * :returns: 无返回值。
   */
  function saveCurrentAnswer(): void {
    if (!currentQuestion.value) return
    answers.value[currentIndex.value] = cloneAnswer(currentAnswer.value)
  }

  /**
   * 从答案数组同步当前题输入。
   *
   * :returns: 无返回值。
   */
  function setCurrentAnswerFromSaved(): void {
    const savedAnswer = answers.value[currentIndex.value]
    currentAnswer.value = savedAnswer === undefined
      ? cloneAnswer(options.defaultAnswerForQuestion(currentQuestion.value))
      : cloneAnswer(savedAnswer)
  }

  /**
   * 初始化答案数组。
   *
   * :returns: 无返回值。
   */
  function initializeAnswers(): void {
    answers.value = options.questions.value.map(question => cloneAnswer(options.defaultAnswerForQuestion(question)))
    currentIndex.value = 0
    markedQuestionIds.value = []
    setCurrentAnswerFromSaved()
  }

  /**
   * 提示恢复草稿，取消时丢弃旧草稿。
   *
   * :returns: 无返回值。
   */
  async function promptRestoreDraft(): Promise<void> {
    const savedDraft = draft.loadDraft()
    if (savedDraft && savedDraft.answers.length === options.questions.value.length) {
      try {
        await appDialog.confirm(
          options.restoreMessage ?? '检测到上次未提交的作答草稿，是否恢复上次进度？',
          '恢复作答草稿',
          { confirmButtonText: '恢复进度', cancelButtonText: '重新开始', type: 'info' }
        )
        draft.restoreDraft(savedDraft)
        if (currentIndex.value >= options.questions.value.length) currentIndex.value = 0
        setCurrentAnswerFromSaved()
        appMessage.success('已恢复上次作答进度')
      } catch {
        draft.clearDraft()
      }
    }

    draftReady.value = true
    draft.enableAutosave()
  }

  /**
   * 切换题目标记。
   *
   * :returns: 无返回值。
   */
  function toggleCurrentMark(): void {
    const questionId = currentQuestion.value?.id
    if (questionId === null || questionId === undefined) return
    const key = questionIdKey(questionId)
    const isMarked = markedQuestionIds.value.some(item => questionIdKey(item) === key)
    markedQuestionIds.value = isMarked
      ? markedQuestionIds.value.filter(item => questionIdKey(item) !== key)
      : [...markedQuestionIds.value, key]
  }

  /**
   * 跳转到指定题目。
   *
   * :param index: 题目序号。
   * :returns: 无返回值。
   */
  function goToQuestion(index: number): void {
    if (index < 0 || index >= options.questions.value.length) return
    saveCurrentAnswer()
    currentIndex.value = index
    setCurrentAnswerFromSaved()
  }

  /**
   * 上一题。
   *
   * :returns: 无返回值。
   */
  function prevQuestion(): void {
    goToQuestion(currentIndex.value - 1)
  }

  /**
   * 下一题。
   *
   * :returns: 无返回值。
   */
  function nextQuestion(): void {
    goToQuestion(currentIndex.value + 1)
  }

  /**
   * 清理草稿并标记已提交。
   *
   * :returns: 无返回值。
   */
  function markSubmitted(): void {
    submitted.value = true
    draft.clearDraft()
  }

  /**
   * 左右键切换题目。
   *
   * :param event: 键盘事件。
   * :returns: 无返回值。
   */
  function handleKeydown(event: KeyboardEvent): void {
    const target = event.target as HTMLElement | null
    if (target && ['INPUT', 'TEXTAREA'].includes(target.tagName)) return
    if (event.key === 'ArrowLeft') {
      event.preventDefault()
      prevQuestion()
    }
    if (event.key === 'ArrowRight') {
      event.preventDefault()
      nextQuestion()
    }
  }

  watch(currentAnswer, saveCurrentAnswer, { deep: true })
  watch(currentQuestion, setCurrentAnswerFromSaved)

  onMounted(() => {
    window.addEventListener('keydown', handleKeydown)
  })

  onBeforeUnmount(() => {
    window.removeEventListener('keydown', handleKeydown)
  })

  return {
    answers,
    answeredCount,
    currentAnswer,
    currentIndex,
    currentQuestion,
    draft,
    goToQuestion,
    initializeAnswers,
    isLastQuestion,
    markSubmitted,
    markedQuestionIds,
    navigationItems,
    nextQuestion,
    prevQuestion,
    progressPercent,
    promptRestoreDraft,
    saveCurrentAnswer,
    shouldBlockLeave,
    submitted,
    toggleCurrentMark,
    unansweredIndices
  }
}
