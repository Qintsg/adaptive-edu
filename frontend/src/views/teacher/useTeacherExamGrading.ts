/**
 * 教师端作业批改工作台状态。
 *
 * :Project: adaptive-edu
 * :File: useTeacherExamGrading.ts
 * :Author: Qintsg
 * :Date: 2026-06-16
 */
import { computed, onBeforeUnmount, onMounted, ref, type ComputedRef, type Ref } from 'vue'
import { appMessage } from '@/utils/feedback'
import {
  getExamResults,
  getStudentExamDetail,
  gradeStudentExamQuestion,
  type ExamIdentifier
} from '@/api/teacher/exam'

type UnknownRecord = Record<string, unknown>
type Identifier = ExamIdentifier

export interface GradingExamSummary {
  id: Identifier
  title: string
}

export interface GradingResultSummary {
  submissionId: Identifier
  studentId: Identifier
  studentName: string
  score: number
  isPassed: boolean
  submittedAtText: string
}

export interface GradingQuestionDetail {
  questionId: Identifier
  content: string
  questionType: string
  studentAnswerText: string
  correctAnswerText: string
  score: number
  maxScore: number
  manualScore: number | null
  manualFeedback: string
  needsManualReview: boolean
}

export interface StudentExamGradingDetail {
  studentName: string
  score: number
  submittedAtText: string
  questions: GradingQuestionDetail[]
}

export interface UseTeacherExamGradingOptions {
  loadExams: () => Promise<void>
}

export interface UseTeacherExamGradingReturn {
  activeGradingQuestion: ComputedRef<GradingQuestionDetail | null>
  activeGradingResult: ComputedRef<GradingResultSummary | null>
  activeQuestionIndex: Ref<number>
  gradingDetail: Ref<StudentExamGradingDetail>
  gradingDialogVisible: Ref<boolean>
  gradingExam: Ref<GradingExamSummary | null>
  gradingLoading: Ref<boolean>
  gradingResults: Ref<GradingResultSummary[]>
  gradingResultsLoading: Ref<boolean>
  gradingSaving: Ref<boolean>
  manualFeedbackInput: Ref<string>
  manualScoreInput: Ref<number>
  nextGradingItem: () => Promise<void>
  openGradingWorkbench: (exam: GradingExamSummary) => Promise<void>
  previousGradingItem: () => Promise<void>
  saveCurrentGrade: () => Promise<void>
  selectGradingQuestion: (index: number) => void
  selectGradingResult: (result: GradingResultSummary, index: number) => Promise<void>
}

const isRecord = (value: unknown): value is UnknownRecord => {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

const normalizeText = (value: unknown): string => value === null || value === undefined ? '' : String(value).trim()

const normalizeNumber = (value: unknown, fallback = 0): number => {
  const parsedValue = Number(value)
  return Number.isFinite(parsedValue) ? parsedValue : fallback
}

const normalizeIdentifier = (value: unknown, fallback: Identifier = ''): Identifier => {
  const text = normalizeText(value)
  if (!text) return fallback
  const parsedValue = Number(text)
  return Number.isFinite(parsedValue) ? parsedValue : text
}

const formatTime = (value: unknown): string => {
  const text = normalizeText(value)
  if (!text) return '-'
  const parsedDate = new Date(text)
  return Number.isNaN(parsedDate.getTime()) ? text : parsedDate.toLocaleString('zh-CN')
}

const formatAnswer = (value: unknown): string => {
  if (Array.isArray(value)) return value.map(item => normalizeText(item)).filter(Boolean).join('、')
  if (isRecord(value)) return normalizeText(value.answer ?? JSON.stringify(value))
  return normalizeText(value) || '未作答'
}

const normalizeResult = (rawResult: unknown, index: number): GradingResultSummary => {
  const result = isRecord(rawResult) ? rawResult : {}
  return {
    submissionId: normalizeIdentifier(result.submission_id, index),
    studentId: normalizeIdentifier(result.user_id ?? result.student_id, index),
    studentName: normalizeText(result.real_name) || normalizeText(result.username) || `学生 ${index + 1}`,
    score: normalizeNumber(result.score),
    isPassed: Boolean(result.is_passed),
    submittedAtText: formatTime(result.submitted_at)
  }
}

const normalizeQuestion = (rawQuestion: unknown, index: number): GradingQuestionDetail => {
  const question = isRecord(rawQuestion) ? rawQuestion : {}
  const maxScore = normalizeNumber(question.max_score ?? question.score, 0)
  return {
    questionId: normalizeIdentifier(question.question_id, index),
    content: normalizeText(question.content) || `题目 ${index + 1}`,
    questionType: normalizeText(question.question_type),
    studentAnswerText: formatAnswer(question.student_answer),
    correctAnswerText: formatAnswer(question.correct_answer),
    score: normalizeNumber(question.score),
    maxScore,
    manualScore: question.manual_score === null || question.manual_score === undefined
      ? null
      : normalizeNumber(question.manual_score),
    manualFeedback: normalizeText(question.manual_feedback),
    needsManualReview: Boolean(question.needs_manual_review)
  }
}

const normalizeStudentDetail = (rawDetail: unknown): StudentExamGradingDetail => {
  const detail = isRecord(rawDetail) ? rawDetail : {}
  const student = isRecord(detail.student) ? detail.student : {}
  const questions = Array.isArray(detail.questions)
    ? detail.questions.map((question, index) => normalizeQuestion(question, index))
    : []
  return {
    studentName: normalizeText(student.real_name) || normalizeText(student.username) || '学生',
    score: normalizeNumber(detail.score),
    submittedAtText: formatTime(detail.submitted_at),
    questions
  }
}

const buildDefaultDetail = (): StudentExamGradingDetail => ({
  studentName: '',
  score: 0,
  submittedAtText: '-',
  questions: []
})

export function useTeacherExamGrading(
  options: UseTeacherExamGradingOptions
): UseTeacherExamGradingReturn {
  const gradingDialogVisible = ref(false)
  const gradingLoading = ref(false)
  const gradingResultsLoading = ref(false)
  const gradingSaving = ref(false)
  const gradingExam = ref<GradingExamSummary | null>(null)
  const gradingResults = ref<GradingResultSummary[]>([])
  const gradingDetail = ref<StudentExamGradingDetail>(buildDefaultDetail())
  const activeResultIndex = ref(0)
  const activeQuestionIndex = ref(0)
  const manualScoreInput = ref(0)
  const manualFeedbackInput = ref('')

  const activeGradingResult = computed(() => gradingResults.value[activeResultIndex.value] ?? null)
  const activeGradingQuestion = computed(() => gradingDetail.value.questions[activeQuestionIndex.value] ?? null)

  const syncGradeInputs = (): void => {
    const question = activeGradingQuestion.value
    manualScoreInput.value = question?.manualScore ?? question?.score ?? 0
    manualFeedbackInput.value = question?.manualFeedback ?? ''
  }

  const loadStudentDetail = async (result: GradingResultSummary, questionIndex = 0): Promise<void> => {
    if (!gradingExam.value) return
    gradingLoading.value = true
    try {
      gradingDetail.value = normalizeStudentDetail(await getStudentExamDetail(gradingExam.value.id, result.studentId))
      activeQuestionIndex.value = Math.min(questionIndex, Math.max(gradingDetail.value.questions.length - 1, 0))
      syncGradeInputs()
    } catch (error) {
      console.error('加载学生作业详情失败:', error)
      appMessage.error('加载学生作业详情失败')
    } finally {
      gradingLoading.value = false
    }
  }

  const loadResults = async (resultIndex = 0, questionIndex = 0): Promise<void> => {
    if (!gradingExam.value) return
    gradingResultsLoading.value = true
    try {
      const payload = await getExamResults(gradingExam.value.id, { page: 1, size: 100 })
      const resultList = isRecord(payload) && Array.isArray(payload.results) ? payload.results : []
      gradingResults.value = resultList.map((result, index) => normalizeResult(result, index))
      activeResultIndex.value = Math.min(resultIndex, Math.max(gradingResults.value.length - 1, 0))
      if (gradingResults.value[activeResultIndex.value]) {
        await loadStudentDetail(gradingResults.value[activeResultIndex.value], questionIndex)
      }
    } catch (error) {
      console.error('加载作业成绩失败:', error)
      appMessage.error('加载作业成绩失败')
    } finally {
      gradingResultsLoading.value = false
    }
  }

  const openGradingWorkbench = async (exam: GradingExamSummary): Promise<void> => {
    gradingExam.value = exam
    gradingDialogVisible.value = true
    gradingDetail.value = buildDefaultDetail()
    await loadResults(0, 0)
  }

  const selectGradingResult = async (result: GradingResultSummary, index: number): Promise<void> => {
    activeResultIndex.value = index
    await loadStudentDetail(result)
  }

  const selectGradingQuestion = (index: number): void => {
    activeQuestionIndex.value = index
    syncGradeInputs()
  }

  const moveCursor = async (delta: number): Promise<void> => {
    const questionCount = gradingDetail.value.questions.length
    const nextQuestionIndex = activeQuestionIndex.value + delta
    if (nextQuestionIndex >= 0 && nextQuestionIndex < questionCount) {
      selectGradingQuestion(nextQuestionIndex)
      return
    }
    const nextResultIndex = activeResultIndex.value + (delta > 0 ? 1 : -1)
    const nextResult = gradingResults.value[nextResultIndex]
    if (!nextResult) return
    activeResultIndex.value = nextResultIndex
    await loadStudentDetail(nextResult, delta > 0 ? 0 : Number.MAX_SAFE_INTEGER)
  }

  const nextGradingItem = async (): Promise<void> => {
    await moveCursor(1)
  }

  const previousGradingItem = async (): Promise<void> => {
    await moveCursor(-1)
  }

  const saveCurrentGrade = async (): Promise<void> => {
    if (!gradingExam.value || !activeGradingResult.value || !activeGradingQuestion.value) return
    gradingSaving.value = true
    try {
      gradingDetail.value = normalizeStudentDetail(await gradeStudentExamQuestion(
        gradingExam.value.id,
        activeGradingResult.value.studentId,
        {
          question_id: activeGradingQuestion.value.questionId,
          score: manualScoreInput.value,
          feedback: manualFeedbackInput.value
        }
      ))
      syncGradeInputs()
      await options.loadExams()
      await loadResults(activeResultIndex.value, activeQuestionIndex.value)
      appMessage.success('批改已保存')
    } catch (error) {
      console.error('保存批改结果失败:', error)
      appMessage.error('保存批改结果失败')
    } finally {
      gradingSaving.value = false
    }
  }

  const handleKeyboard = (event: KeyboardEvent): void => {
    if (!gradingDialogVisible.value) return
    const target = event.target
    if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return
    if (event.key.toLowerCase() === 'j') {
      event.preventDefault()
      void nextGradingItem()
    }
    if (event.key.toLowerCase() === 'k') {
      event.preventDefault()
      void previousGradingItem()
    }
  }

  onMounted(() => {
    window.addEventListener('keydown', handleKeyboard)
  })

  onBeforeUnmount(() => {
    window.removeEventListener('keydown', handleKeyboard)
  })

  return {
    activeGradingQuestion,
    activeGradingResult,
    activeQuestionIndex,
    gradingDetail,
    gradingDialogVisible,
    gradingExam,
    gradingLoading,
    gradingResults,
    gradingResultsLoading,
    gradingSaving,
    manualFeedbackInput,
    manualScoreInput,
    nextGradingItem,
    openGradingWorkbench,
    previousGradingItem,
    saveCurrentGrade,
    selectGradingQuestion,
    selectGradingResult
  }
}
