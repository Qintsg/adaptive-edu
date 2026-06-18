/**
 * 测评报告视图模型。
 *
 * :Project: adaptive-edu
 * :File: assessmentReportModels.ts
 * :Author: Qintsg
 * :Date: 2026-06-13
 */
export interface AssessmentFeedbackModel {
  analysis: string
  knowledgeGaps: string[]
  recommendations: string[]
  nextTasks: string[]
  encouragementText: string
}

export interface AssessmentMasteryModel {
  id: number | string
  pointId: number | string
  name: string
  masteryRate: number
  masteryPercent: number
  level: string
  isWeak: boolean
}

export interface AssessmentQuestionOptionModel {
  id: number | string
  prefix: string
  label: string
  isCorrect: boolean
  isSelected: boolean
}

export interface AssessmentQuestionDetailModel {
  id: number | string
  content: string
  options: AssessmentQuestionOptionModel[]
  isCorrect: boolean
  studentAnswerDisplay: string
  studentAnswer: unknown
  correctAnswerDisplay: string
  correctAnswer: unknown
  analysis: string
}

export interface AssessmentReportModel {
  score: number
  totalScore: number
  correctCount: number
  totalCount: number
  feedback: AssessmentFeedbackModel | null
  mastery: AssessmentMasteryModel[]
  questionDetails: AssessmentQuestionDetailModel[]
}

/**
 * 判断对象记录。
 *
 * :param value: 输入值。
 * :returns: 是否为记录对象。
 */
function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {}
}

/**
 * 规整文本。
 *
 * :param value: 原始值。
 * :returns: 去空白字符串。
 */
export function normalizeText(value: unknown): string {
  if (value === null || value === undefined) return ''
  return String(value).trim()
}

/**
 * 规整字符串数组。
 *
 * :param value: 原始数组。
 * :returns: 非空字符串数组。
 */
export function normalizeStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.map(item => normalizeText(item)).filter(item => item.length > 0)
}

/**
 * 规整反馈报告字段。
 *
 * :param value: 原始反馈。
 * :returns: 反馈模型。
 */
export function normalizeFeedback(value: unknown): AssessmentFeedbackModel | null {
  const feedback = asRecord(value)
  if (!Object.keys(feedback).length) return null
  return {
    analysis: normalizeText(feedback.analysis),
    knowledgeGaps: normalizeStringList(feedback.knowledge_gaps),
    recommendations: normalizeStringList(feedback.recommendations),
    nextTasks: normalizeStringList(feedback.next_tasks),
    encouragementText: normalizeText(feedback.encouragement)
  }
}

/**
 * 规整掌握度数值。
 *
 * :param value: 原始掌握度。
 * :returns: 0 到 1 的掌握度。
 */
export function normalizeMasteryRate(value: unknown): number {
  const parsedRate = Number(value)
  if (!Number.isFinite(parsedRate)) return 0
  return Math.min(Math.max(parsedRate, 0), 1)
}

/**
 * 掌握度标签。
 *
 * :param rate: 掌握度。
 * :returns: 状态文案。
 */
export function masteryLevel(rate: number): string {
  if (rate >= 0.8) return '扎实'
  if (rate >= 0.6) return '待巩固'
  return '薄弱'
}

/**
 * 规整掌握度条目。
 *
 * :param value: 原始条目。
 * :param index: 序号。
 * :returns: 掌握度模型。
 */
export function normalizeMasteryItem(value: unknown, index: number): AssessmentMasteryModel {
  const item = asRecord(value)
  const masteryRate = normalizeMasteryRate(item.mastery_rate)
  const pointId = item.point_id ?? item.id ?? ''
  return {
    id: (pointId || `mastery_${index}`) as number | string,
    pointId: pointId as number | string,
    name: normalizeText(item.point_name ?? item.name) || `知识点 ${index + 1}`,
    masteryRate,
    masteryPercent: Math.round(masteryRate * 100),
    level: masteryLevel(masteryRate),
    isWeak: masteryRate < 0.6
  }
}

/**
 * 规整选项明细。
 *
 * :param value: 原始选项。
 * :param index: 序号。
 * :returns: 选项模型。
 */
export function normalizeQuestionOption(value: unknown, index: number): AssessmentQuestionOptionModel {
  const option = asRecord(value)
  const rawLabel = option.label ?? option.content ?? option.value
  return {
    id: (option.option_id ?? option.id ?? `${index}`) as number | string,
    prefix: normalizeText(option.letter ?? option.value) || String.fromCharCode(65 + (index % 26)),
    label: normalizeText(rawLabel) || `选项 ${index + 1}`,
    isCorrect: Boolean(option.is_correct_option ?? option.is_correct),
    isSelected: Boolean(option.is_student_selected ?? option.selected)
  }
}

/**
 * 规整题目明细。
 *
 * :param value: 原始题目明细。
 * :param index: 序号。
 * :returns: 题目明细模型。
 */
export function normalizeQuestionDetail(value: unknown, index: number): AssessmentQuestionDetailModel {
  const question = asRecord(value)
  return {
    id: (question.question_id ?? question.id ?? index) as number | string,
    content: normalizeText(question.content) || `第 ${index + 1} 题`,
    options: Array.isArray(question.options)
      ? question.options.map((option, optionIndex) => normalizeQuestionOption(option, optionIndex))
      : [],
    isCorrect: Boolean(question.is_correct),
    studentAnswerDisplay: normalizeText(question.student_answer_display),
    studentAnswer: question.student_answer,
    correctAnswerDisplay: normalizeText(question.correct_answer_display),
    correctAnswer: question.correct_answer,
    analysis: normalizeText(question.analysis)
  }
}

/**
 * 规整完整报告响应。
 *
 * :param value: 原始后端响应。
 * :returns: 报告模型。
 */
export function normalizeAssessmentReportData(value: unknown): AssessmentReportModel | null {
  const payload = asRecord(value)
  if (!Object.keys(payload).length) return null

  const questionDetails = Array.isArray(payload.question_details)
    ? payload.question_details.map((question, index) => normalizeQuestionDetail(question, index))
    : []
  const mastery = Array.isArray(payload.mastery)
    ? payload.mastery.map((item, index) => normalizeMasteryItem(item, index))
    : []
  const totalCount = Number(payload.total_count ?? questionDetails.length)
  const correctCount = Number(payload.correct_count ?? questionDetails.filter(question => question.isCorrect).length)
  const totalScore = Number(payload.total_score ?? 100)

  return {
    score: Number(payload.score ?? 0),
    totalScore: Number.isFinite(totalScore) ? totalScore : 100,
    correctCount: Number.isFinite(correctCount) ? correctCount : 0,
    totalCount: Number.isFinite(totalCount) ? totalCount : questionDetails.length,
    feedback: normalizeFeedback(payload.feedback_report),
    mastery,
    questionDetails
  }
}
