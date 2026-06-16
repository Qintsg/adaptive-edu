/**
 * 教师端作业成绩分析状态。
 *
 * :Project: adaptive-edu
 * :File: useTeacherExamAnalysis.ts
 * :Author: Qintsg
 * :Date: 2026-06-16
 */
import { computed, ref, type ComputedRef, type Ref } from 'vue'
import { appMessage } from '@/utils/feedback'
import {
  getExamAnalysis,
  getExamResults,
  type ExamIdentifier
} from '@/api/teacher/exam'

type UnknownRecord = Record<string, unknown>
type Identifier = ExamIdentifier

export interface AnalysisExamSummary {
  id: Identifier
  title: string
  passScore: number
}

export interface ScoreDistributionItem {
  label: string
  count: number
  percent: number
}

export interface QuestionAccuracyItem {
  questionId: Identifier
  content: string
  accuracy: number
  correctCount: number
  totalCount: number
  avgScore: number
  maxScore: number
}

export interface LowScoreStudent {
  studentId: Identifier
  studentName: string
  score: number
  submittedAtText: string
}

export interface AnalysisStatistics {
  totalSubmissions: number
  passRate: number
  avgScore: number
  maxScore: number
  minScore: number
}

export interface UseTeacherExamAnalysisReturn {
  analysisDialogVisible: Ref<boolean>
  analysisExam: Ref<AnalysisExamSummary | null>
  analysisLoading: Ref<boolean>
  analysisStatistics: Ref<AnalysisStatistics>
  lowScoreStudents: ComputedRef<LowScoreStudent[]>
  openAnalysisDialog: (exam: AnalysisExamSummary) => Promise<void>
  questionAccuracyItems: Ref<QuestionAccuracyItem[]>
  scoreDistributionItems: Ref<ScoreDistributionItem[]>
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

const buildDefaultStatistics = (): AnalysisStatistics => ({
  totalSubmissions: 0,
  passRate: 0,
  avgScore: 0,
  maxScore: 0,
  minScore: 0
})

const normalizeDistribution = (rawDistribution: unknown): ScoreDistributionItem[] => {
  const distribution = isRecord(rawDistribution) ? rawDistribution : {}
  const totalCount = Object.values(distribution)
    .map(value => normalizeNumber(value))
    .reduce((sum, count) => sum + count, 0)
  return Object.entries(distribution).map(([label, count]) => {
    const normalizedCount = normalizeNumber(count)
    return {
      label,
      count: normalizedCount,
      percent: totalCount ? Math.round((normalizedCount / totalCount) * 100) : 0
    }
  })
}

const normalizeQuestionAccuracy = (rawQuestion: unknown, index: number): QuestionAccuracyItem => {
  const question = isRecord(rawQuestion) ? rawQuestion : {}
  return {
    questionId: normalizeIdentifier(question.question_id, index),
    content: normalizeText(question.content) || `题目 ${index + 1}`,
    accuracy: Math.round(normalizeNumber(question.accuracy) * 100),
    correctCount: normalizeNumber(question.correct_count),
    totalCount: normalizeNumber(question.total_count),
    avgScore: normalizeNumber(question.avg_score),
    maxScore: normalizeNumber(question.max_score)
  }
}

const normalizeLowScoreStudent = (rawResult: unknown, index: number): LowScoreStudent => {
  const result = isRecord(rawResult) ? rawResult : {}
  return {
    studentId: normalizeIdentifier(result.user_id ?? result.student_id, index),
    studentName: normalizeText(result.real_name) || normalizeText(result.username) || `学生 ${index + 1}`,
    score: normalizeNumber(result.score),
    submittedAtText: formatTime(result.submitted_at)
  }
}

export function useTeacherExamAnalysis(): UseTeacherExamAnalysisReturn {
  const analysisDialogVisible = ref(false)
  const analysisLoading = ref(false)
  const analysisExam = ref<AnalysisExamSummary | null>(null)
  const analysisStatistics = ref<AnalysisStatistics>(buildDefaultStatistics())
  const scoreDistributionItems = ref<ScoreDistributionItem[]>([])
  const questionAccuracyItems = ref<QuestionAccuracyItem[]>([])
  const analysisResults = ref<LowScoreStudent[]>([])

  const lowScoreStudents = computed(() => {
    const passScore = analysisExam.value?.passScore ?? 60
    return [...analysisResults.value]
      .filter(student => student.score < passScore)
      .sort((left, right) => left.score - right.score)
      .slice(0, 8)
  })

  const openAnalysisDialog = async (exam: AnalysisExamSummary): Promise<void> => {
    analysisExam.value = exam
    analysisDialogVisible.value = true
    analysisLoading.value = true
    try {
      const [analysisPayload, resultPayload] = await Promise.all([
        getExamAnalysis(exam.id),
        getExamResults(exam.id, { page: 1, size: 100 })
      ])
      const analysis = isRecord(analysisPayload) ? analysisPayload : {}
      const statistics = isRecord(analysis.statistics) ? analysis.statistics : {}
      analysisStatistics.value = {
        totalSubmissions: normalizeNumber(statistics.total_submissions ?? analysis.total_submissions),
        passRate: Math.round(normalizeNumber(statistics.pass_rate) * 100),
        avgScore: normalizeNumber(statistics.avg_score),
        maxScore: normalizeNumber(statistics.max_score),
        minScore: normalizeNumber(statistics.min_score)
      }
      scoreDistributionItems.value = normalizeDistribution(analysis.score_distribution)
      questionAccuracyItems.value = Array.isArray(analysis.question_analysis)
        ? analysis.question_analysis.map((question, index) => normalizeQuestionAccuracy(question, index))
        : []
      const resultList = isRecord(resultPayload) && Array.isArray(resultPayload.results) ? resultPayload.results : []
      analysisResults.value = resultList.map((result, index) => normalizeLowScoreStudent(result, index))
    } catch (error) {
      console.error('加载成绩分析失败:', error)
      appMessage.error('加载成绩分析失败')
    } finally {
      analysisLoading.value = false
    }
  }

  return {
    analysisDialogVisible,
    analysisExam,
    analysisLoading,
    analysisStatistics,
    lowScoreStudents,
    openAnalysisDialog,
    questionAccuracyItems,
    scoreDistributionItems
  }
}
