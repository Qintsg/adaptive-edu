/**
 * 作业反馈报告视图模型归一化工具。
 *
 * :Project: adaptive-edu
 * :File: feedbackReportModels.ts
 * :Author: Qintsg
 * :Date: 2026-06-15
 */

export const aiProgressStages = [
  { at: 0, text: '正在准备分析环境...' },
  { at: 12, text: '正在解析答题数据...' },
  { at: 28, text: '正在评估知识掌握度...' },
  { at: 45, text: '正在生成个性化建议...' },
  { at: 65, text: '正在整合分析报告...' },
  { at: 82, text: '正在优化报告内容...' },
  { at: 92, text: '即将完成，请稍候...' }
]

type UnknownRecord = Record<string, unknown>

export interface ExamResultModel {
  reportId: string
  titleText: string
  score: number
  totalScore: number
  correctCount: number
  wrongCount: number
  accuracy: number
  passed: boolean
}

export interface AiAnalysisModel {
  summary: string
  analysis: string
  knowledgeGaps: string[]
  suggestions: string[]
  nextTasks: string[]
  conclusion: string
}

export interface ReviewOptionModel {
  optionKey: string
  optionPrefix: string
  optionText: string
  isCorrectOption: boolean
  isStudentSelected: boolean
}

export interface QuestionDetailModel {
  questionId: string
  contentText: string
  isCorrect: boolean
  studentAnswer: unknown
  correctAnswer: unknown
  studentAnswerText: string
  correctAnswerText: string
  analysisText: string
  optionList: ReviewOptionModel[]
}

export interface MasteryChangeModel {
  knowledgePointId: string
  knowledgePointName: string
  masteryBefore: number
  masteryAfter: number
}

export interface ExamResultPayloadModel {
  examResult: ExamResultModel
  questionDetails: QuestionDetailModel[]
}

export interface AiFeedbackPayloadModel {
  status: string
  pollIntervalMs: number
  generatedAt: string
  analysis: AiAnalysisModel
  masteryChanges: MasteryChangeModel[]
}

export interface FeedbackHistoryItemModel {
  reportId: string
  examId: string
  examTitle: string
  status: string
  score: number
  totalScore: number
  accuracy: number
  summary: string
  generatedAt: string
  actionUrl: string
}

function normalizeObject(value: unknown): UnknownRecord {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as UnknownRecord : {}
}

export function normalizeText(value: unknown, fallback = ''): string {
  if (Array.isArray(value)) return normalizeText(value[0], fallback)
  if (typeof value === 'string') {
    const trimmedValue = value.trim()
    return trimmedValue || fallback
  }
  if (typeof value === 'number') return String(value)
  return fallback
}

function normalizeNumber(value: unknown, fallback = 0): number {
  const parsedValue = Number(value)
  return Number.isFinite(parsedValue) ? parsedValue : fallback
}

export function normalizeIdentifier(value: unknown, fallback = ''): string {
  if (Array.isArray(value)) return normalizeIdentifier(value[0], fallback)
  if (value === null || value === undefined) return fallback
  const normalizedValue = String(value).trim()
  return normalizedValue || fallback
}

function normalizeListFromPayload(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

export function buildDefaultExamResult(targetReportId = ''): ExamResultModel {
  return {
    reportId: targetReportId,
    titleText: '',
    score: 0,
    totalScore: 100,
    correctCount: 0,
    wrongCount: 0,
    accuracy: 0,
    passed: false
  }
}

export function buildDefaultAiAnalysis(): AiAnalysisModel {
  return {
    summary: '',
    analysis: '',
    knowledgeGaps: [],
    suggestions: [],
    nextTasks: [],
    conclusion: ''
  }
}

function normalizeReviewOption(option: unknown, optionIndex: number): ReviewOptionModel {
  const payload = normalizeObject(option)
  const fallbackPrefix = String.fromCharCode(65 + (optionIndex % 26))
  const optionPrefix = normalizeText(payload.letter ?? payload.value ?? payload.label, fallbackPrefix)
  const optionText = normalizeText(payload.label ?? payload.content ?? payload.value, optionPrefix)
  return {
    optionKey: `${optionPrefix}-${optionIndex}`,
    optionPrefix,
    optionText,
    isCorrectOption: payload.is_correct_option === true,
    isStudentSelected: payload.is_student_selected === true
  }
}

function normalizeQuestionDetail(question: unknown, questionIndex: number): QuestionDetailModel {
  const payload = normalizeObject(question)
  return {
    questionId: normalizeIdentifier(payload.question_id, String(questionIndex + 1)),
    contentText: normalizeText(payload.content, `第 ${questionIndex + 1} 题`),
    isCorrect: payload.is_correct === true,
    studentAnswer: payload.student_answer,
    correctAnswer: payload.correct_answer,
    studentAnswerText: normalizeText(payload.student_answer_display),
    correctAnswerText: normalizeText(payload.correct_answer_display),
    analysisText: normalizeText(payload.analysis),
    optionList: normalizeListFromPayload(payload.options).map((option, optionIndex) => (
      normalizeReviewOption(option, optionIndex)
    ))
  }
}

function normalizeQuestionDetails(resultData: UnknownRecord): QuestionDetailModel[] {
  const detailedQuestionList = normalizeListFromPayload(resultData.question_details)
  const fallbackQuestionList = normalizeListFromPayload(resultData.questions)
  const questionList = detailedQuestionList.length > 0 ? detailedQuestionList : fallbackQuestionList
  return questionList.map((question, questionIndex) => normalizeQuestionDetail(question, questionIndex))
}

export function normalizeExamResultPayload(resultData: unknown, targetReportId = ''): ExamResultPayloadModel {
  const payload = normalizeObject(resultData)
  const normalizedQuestionDetails = normalizeQuestionDetails(payload)
  const correctCount = Math.max(
    0,
    normalizeNumber(payload.correct_count, normalizedQuestionDetails.filter((item) => item.isCorrect).length)
  )
  const totalCount = Math.max(0, normalizeNumber(payload.total_count, normalizedQuestionDetails.length))
  const accuracy = normalizeNumber(payload.accuracy, totalCount ? Math.round((correctCount / totalCount) * 1000) / 10 : 0)

  return {
    examResult: {
      reportId: targetReportId,
      titleText: normalizeText(payload.exam_title, '作业反馈'),
      score: normalizeNumber(payload.score, 0),
      totalScore: Math.max(normalizeNumber(payload.total_score, 100), 1),
      correctCount,
      wrongCount: Math.max(totalCount - correctCount, 0),
      accuracy,
      passed: payload.passed === true
    },
    questionDetails: normalizedQuestionDetails
  }
}

function normalizeTaskText(task: unknown): string {
  if (typeof task === 'string') return normalizeText(task)
  if (task && typeof task === 'object') {
    const payload = task as UnknownRecord
    const preferredText = normalizeText(payload.description ?? payload.title ?? payload.content)
    return preferredText || JSON.stringify(task)
  }
  return ''
}

function normalizeMasteryChange(item: unknown, itemIndex: number): MasteryChangeModel {
  const payload = normalizeObject(item)
  return {
    knowledgePointId: normalizeIdentifier(payload.knowledge_point_id, String(itemIndex + 1)),
    knowledgePointName: normalizeText(payload.knowledge_point_name, `知识点 ${itemIndex + 1}`),
    masteryBefore: normalizeNumber(payload.mastery_before, 0),
    masteryAfter: normalizeNumber(payload.mastery_after, 0)
  }
}

function normalizeFeedbackHistoryItem(item: unknown, itemIndex: number): FeedbackHistoryItemModel {
  const payload = normalizeObject(item)
  return {
    reportId: normalizeIdentifier(payload.report_id, String(itemIndex + 1)),
    examId: normalizeIdentifier(payload.exam_id),
    examTitle: normalizeText(payload.exam_title, `反馈报告 ${itemIndex + 1}`),
    status: normalizeText(payload.status, 'pending').toLowerCase(),
    score: normalizeNumber(payload.score),
    totalScore: Math.max(normalizeNumber(payload.total_score, 100), 1),
    accuracy: normalizeNumber(payload.accuracy),
    summary: normalizeText(payload.summary),
    generatedAt: normalizeText(payload.generated_at),
    actionUrl: normalizeText(payload.action_url)
  }
}

export function normalizeAiFeedbackPayload(feedbackData: unknown): AiFeedbackPayloadModel {
  const payload = normalizeObject(feedbackData)
  const overview = normalizeObject(payload.overview)
  const normalizedStatus = normalizeText(payload.status, 'completed') || 'completed'

  return {
    status: normalizedStatus,
    pollIntervalMs: Math.max(normalizeNumber(payload.poll_interval_ms, 2000), 500),
    generatedAt: normalizeText(payload.generated_at),
    analysis: {
      summary: normalizeText(
        payload.summary ?? overview.summary,
        normalizedStatus === 'pending' ? '成绩已生成，AI 报告正在生成中...' : '暂无分析摘要'
      ),
      analysis: normalizeText(payload.analysis),
      knowledgeGaps: normalizeListFromPayload(payload.knowledge_gaps ?? overview.knowledge_gaps)
        .map((item) => normalizeText(item))
        .filter(Boolean),
      suggestions: normalizeListFromPayload(payload.recommendations)
        .map((item) => normalizeTaskText(item))
        .filter(Boolean),
      nextTasks: normalizeListFromPayload(payload.next_tasks)
        .map((item) => normalizeTaskText(item))
        .filter(Boolean),
      conclusion: normalizeText(payload.conclusion)
    },
    masteryChanges: normalizeListFromPayload(payload.mastery_changes)
      .map((item, itemIndex) => normalizeMasteryChange(item, itemIndex))
  }
}

export function normalizeFeedbackHistoryPayload(rawPayload: unknown): FeedbackHistoryItemModel[] {
  const payload = normalizeObject(rawPayload)
  return normalizeListFromPayload(payload.reports)
    .map((item, itemIndex) => normalizeFeedbackHistoryItem(item, itemIndex))
    .filter((item) => item.status === 'completed')
}

export function formatAnswer(answer: unknown): string {
  if (answer === null || answer === undefined || answer === '') return '未作答'
  if (typeof answer === 'boolean') return answer ? '正确' : '错误'
  if (Array.isArray(answer)) return answer.join('、')
  if (typeof answer === 'object') {
    const payload = normalizeObject(answer)
    if (Array.isArray(payload.answers)) return payload.answers.join('、')
    if (payload.answer !== undefined) return String(payload.answer)
  }
  return String(answer)
}
