/**
 * 作业反馈报告页面状态编排。
 *
 * :Project: adaptive-edu
 * :File: useFeedbackReport.ts
 * :Author: Qintsg
 * :Date: 2026-06-15
 */

import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { appMessage } from '@/utils/feedback'
import { generateFeedback, getExamResult, getFeedback, getFeedbackHistory } from '@/api/student/exam'
import { useCourseStore } from '@/stores/course'
import {
  aiProgressStages,
  buildDefaultAiAnalysis,
  buildDefaultExamResult,
  formatAnswer,
  normalizeAiFeedbackPayload,
  normalizeExamResultPayload,
  normalizeFeedbackHistoryPayload,
  normalizeIdentifier,
  type AiAnalysisModel,
  type ExamResultModel,
  type FeedbackHistoryItemModel,
  type MasteryChangeModel,
  type QuestionDetailModel
} from './feedbackReportModels'

export function useFeedbackReport() {
  const router = useRouter()
  const route = useRoute()
  const courseStore = useCourseStore()
  const reportId = normalizeIdentifier(route.params['reportId'])
  const loading = ref(true)
  const aiRetrying = ref(false)
  const historyLoading = ref(false)
  const questionDetails = ref<QuestionDetailModel[]>([])
  const masteryChanges = ref<MasteryChangeModel[]>([])
  const feedbackHistory = ref<FeedbackHistoryItemModel[]>([])
  const feedbackGeneratedAt = ref('')
  const feedbackStatus = ref('pending')
  const pollAttempts = ref(0)
  const pollTimer = ref<number | null>(null)
  const maxPollAttempts = 60
  const aiProgressPercent = ref(0)
  const aiProgressStageText = ref('正在准备分析环境...')
  const examResult = ref<ExamResultModel>(buildDefaultExamResult(reportId))
  const aiAnalysis = ref<AiAnalysisModel>(buildDefaultAiAnalysis())
  let aiProgressTimer: number | null = null
  let aiProgressStageIndex = 0

  const statusLabel = computed(() => {
    if (feedbackStatus.value === 'pending') return '生成中'
    if (feedbackStatus.value === 'failed') return '生成失败'
    return '已完成'
  })

  const statusTagType = computed(() => {
    if (feedbackStatus.value === 'pending') return 'info'
    if (feedbackStatus.value === 'failed') return 'warning'
    return 'success'
  })

  const scorePercent = computed(() => {
    const totalScore = examResult.value.totalScore || 100
    return Math.min(Math.round((Number(examResult.value.score || 0) / totalScore) * 100), 100)
  })

  const scoreColor = computed(() => {
    const percentage = scorePercent.value
    if (percentage >= 90) return '#22a06b'
    if (percentage >= 70) return '#129a74'
    if (percentage >= 60) return '#dd8f1d'
    return '#d45050'
  })

  const displayConclusion = computed(() => {
    const conclusion = (aiAnalysis.value.conclusion || '').trim()
    const summary = (aiAnalysis.value.summary || '').trim()
    const analysis = (aiAnalysis.value.analysis || '').trim()
    return !conclusion || conclusion === summary || conclusion === analysis ? '' : conclusion
  })

  const reportEvidenceLabel = computed(() => {
    const questionCount = questionDetails.value.length
    const masteryCount = masteryChanges.value.length
    const parts = [`基于 ${questionCount} 道答题记录`]
    if (masteryCount) parts.push(`${masteryCount} 个知识点变化`)
    return parts.join(' / ')
  })

  const generatedAtLabel = computed(() => {
    if (!feedbackGeneratedAt.value) return '等待 AI 报告生成'
    const parsedDate = new Date(feedbackGeneratedAt.value)
    if (Number.isNaN(parsedDate.getTime())) return feedbackGeneratedAt.value
    return parsedDate.toLocaleString('zh-CN', { hour12: false })
  })

  function stopAIProgress(): void {
    if (aiProgressTimer) {
      window.clearInterval(aiProgressTimer)
      aiProgressTimer = null
    }
  }

  function startAIProgress(): void {
    stopAIProgress()
    aiProgressPercent.value = 0
    aiProgressStageIndex = 0
    aiProgressStageText.value = aiProgressStages[0].text
    aiProgressTimer = window.setInterval(() => {
      aiProgressPercent.value = Math.min(aiProgressPercent.value + Math.floor(Math.random() * 4) + 1, 95)
      while (aiProgressStageIndex < aiProgressStages.length - 1 && aiProgressPercent.value >= aiProgressStages[aiProgressStageIndex + 1].at) {
        aiProgressStageIndex++
      }
      aiProgressStageText.value = aiProgressStages[aiProgressStageIndex].text
    }, 800)
  }

  function finishAIProgress(): void {
    stopAIProgress()
    aiProgressPercent.value = 100
    aiProgressStageText.value = 'AI 报告已生成'
  }

  function clearPollTimer(): void {
    if (pollTimer.value) {
      window.clearTimeout(pollTimer.value)
      pollTimer.value = null
    }
  }

  function schedulePoll(delay = 2000): void {
    clearPollTimer()
    if (feedbackStatus.value !== 'pending' || pollAttempts.value >= maxPollAttempts) return
    pollTimer.value = window.setTimeout(async () => {
      pollAttempts.value += 1
      await loadAIFeedback(reportId)
    }, delay)
  }

  async function loadFeedbackReport(): Promise<void> {
    loading.value = true
    try {
      if (!reportId) throw new Error('missing-report-id')

      const normalizedResult = normalizeExamResultPayload(await getExamResult(reportId), reportId)
      questionDetails.value = normalizedResult.questionDetails
      examResult.value = normalizedResult.examResult
    } catch (error) {
      console.error('获取反馈报告失败:', error)
      appMessage.error('获取反馈报告失败')
    } finally {
      loading.value = false
    }

    if (!reportId) return
    pollAttempts.value = 0
    await loadAIFeedback(reportId)
  }

  async function loadFeedbackHistory(): Promise<void> {
    historyLoading.value = true
    try {
      feedbackHistory.value = normalizeFeedbackHistoryPayload(
        await getFeedbackHistory(courseStore.courseId, { limit: 12 })
      )
    } catch (error) {
      console.warn('获取反馈报告历史失败:', error)
    } finally {
      historyLoading.value = false
    }
  }

  async function loadAIFeedback(examId = reportId): Promise<void> {
    try {
      const normalizedExamId = normalizeIdentifier(examId, reportId)
      if (!normalizedExamId) throw new Error('missing-report-id')

      const normalizedFeedback = normalizeAiFeedbackPayload(await getFeedback(normalizedExamId))
      feedbackStatus.value = normalizedFeedback.status
      aiAnalysis.value = normalizedFeedback.analysis
      masteryChanges.value = normalizedFeedback.masteryChanges
      feedbackGeneratedAt.value = normalizedFeedback.generatedAt

      if (feedbackStatus.value === 'pending') {
        if (!aiProgressTimer) startAIProgress()
        schedulePoll(normalizedFeedback.pollIntervalMs)
      } else {
        finishAIProgress()
        clearPollTimer()
      }
    } catch (error) {
      stopAIProgress()
      clearPollTimer()
      feedbackStatus.value = 'failed'
      aiAnalysis.value = {
        ...buildDefaultAiAnalysis(),
        summary: '反馈报告获取失败'
      }
      masteryChanges.value = []
      console.error('获取 AI 分析失败:', error)
    }
  }

  async function retryAIFeedback(): Promise<void> {
    aiRetrying.value = true
    try {
      if (!reportId) throw new Error('missing-report-id')

      await generateFeedback(reportId, true)
      feedbackStatus.value = 'pending'
      pollAttempts.value = 0
      startAIProgress()
      await loadAIFeedback(reportId)
      appMessage.success('AI 报告已重新排队生成')
    } catch (error) {
      console.error('重新获取 AI 分析失败:', error)
      appMessage.error('重新获取 AI 分析失败')
    } finally {
      aiRetrying.value = false
    }
  }

  function goBack(): void {
    router.push('/student/exams')
  }

  function retryExam(): void {
    router.push(`/student/exam/${reportId}`)
  }

  function goToLearningPath(): void {
    router.push('/student/learning-path')
  }

  function openHistoryReport(item: FeedbackHistoryItemModel): void {
    if (!item.examId || item.examId === reportId) return
    router.push(`/student/feedback/${item.examId}`)
  }

  function applySuggestion(pointId?: string): void {
    const normalizedPointId = normalizeIdentifier(pointId)
    if (normalizedPointId) {
      router.push({
        path: '/student/knowledge-map',
        query: { point_id: normalizedPointId, source: 'feedback', exam_id: reportId }
      })
      return
    }
    router.push({
      path: '/student/learning-path',
      query: { source: 'feedback', exam_id: reportId }
    })
  }

  function printReport(): void {
    window.print()
  }

  onMounted(() => {
    void loadFeedbackReport()
    void loadFeedbackHistory()
  })

  onUnmounted(() => {
    stopAIProgress()
    clearPollTimer()
  })

  return {
    aiAnalysis,
    aiProgressPercent,
    aiProgressStageText,
    aiRetrying,
    displayConclusion,
    examResult,
    feedbackGeneratedAt,
    feedbackHistory,
    feedbackStatus,
    formatAnswer,
    generatedAtLabel,
    goBack,
    goToLearningPath,
    historyLoading,
    loadFeedbackHistory,
    openHistoryReport,
    printReport,
    applySuggestion,
    loading,
    masteryChanges,
    reportEvidenceLabel,
    questionDetails,
    retryAIFeedback,
    retryExam,
    scoreColor,
    scorePercent,
    statusLabel,
    statusTagType
  }
}
