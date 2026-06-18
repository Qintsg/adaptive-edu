/**
 * 学生端考试作答数据模型。
 *
 * :Project: adaptive-edu
 * :File: examTakingModels.ts
 * :Author: Qintsg
 * :Date: 2026-06-14
 */
import type { AnswerDraftPayload, AnswerDraftValue } from '@/composables/useAnswerDraft'

type UnknownRecord = Record<string, unknown>

export type ExamAnswerValue = AnswerDraftValue

export interface ExamInfoModel {
  examId: string
  titleText: string
  durationMinutes: number
}

export interface ExamQuestionOptionModel {
  optionValue: string
  optionLabel: string
  optionContent: string
}

export interface ExamQuestionModel {
  questionId: string
  stem: string
  answerMode: string
  questionTypeText: string
  questionTagType: 'info' | 'warning' | 'success' | 'error'
  score: number
  optionList: ExamQuestionOptionModel[]
}

export interface ExamDetailModel extends ExamInfoModel {
  questions: ExamQuestionModel[]
}

export interface ExamNavigationItemModel {
  index: number
  questionId: string
  answered: boolean
  current: boolean
  marked: boolean
}

export interface ExamServerDraftModel {
  submitted: boolean
  hasDraft: boolean
  answers: Record<string, ExamAnswerValue>
  answerCount: number
  savedAt: string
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

function normalizeQuestionType(type: unknown, optionCount = 0): string {
  const normalizedType = normalizeText(type).toLowerCase()
  const questionTypeMap = {
    single: 'singleChoice',
    single_choice: 'singleChoice',
    multiple: 'multipleChoice',
    multiple_choice: 'multipleChoice',
    true_false: 'trueFalse',
    judge: 'trueFalse',
    fill_blank: 'fillBlank',
    fill: 'fillBlank',
    short_answer: 'shortAnswer',
    essay: 'shortAnswer'
  } as Record<string, string>
  return questionTypeMap[normalizedType] || (optionCount > 0 ? 'singleChoice' : 'shortAnswer')
}

function getQuestionTagType(type: string): ExamQuestionModel['questionTagType'] {
  const types = {
    singleChoice: 'info',
    multipleChoice: 'warning',
    trueFalse: 'success',
    fillBlank: 'info',
    shortAnswer: 'error'
  } as Record<string, ExamQuestionModel['questionTagType']>
  return types[type] || 'info'
}

function getQuestionTypeName(type: string): string {
  const names = {
    singleChoice: '单选',
    multipleChoice: '多选',
    trueFalse: '判断',
    fillBlank: '填空',
    shortAnswer: '简答'
  } as Record<string, string>
  return names[type] || '未知'
}

export function buildDefaultExamInfo(targetExamId = ''): ExamInfoModel {
  return {
    examId: targetExamId,
    titleText: 'Loading...',
    durationMinutes: 60
  }
}

function normalizeQuestionOption(option: unknown, optionIndex: number): ExamQuestionOptionModel {
  const fallbackLabel = String.fromCharCode(65 + (optionIndex % 26))
  const primitiveOption = typeof option === 'string' || typeof option === 'number' ? String(option) : ''
  const payload = normalizeObject(option)
  const optionValue = normalizeText(payload.value ?? payload.label ?? primitiveOption, fallbackLabel)
  const optionContent = normalizeText(payload.content ?? payload.text ?? primitiveOption, optionValue)
  return {
    optionValue,
    optionLabel: optionValue,
    optionContent
  }
}

function normalizeExamQuestion(question: unknown, questionIndex: number): ExamQuestionModel {
  const payload = normalizeObject(question)
  const optionList = normalizeListFromPayload(payload.options).map((option, optionIndex) => (
    normalizeQuestionOption(option, optionIndex)
  ))
  const answerMode = normalizeQuestionType(payload.type ?? payload.question_type, optionList.length)
  return {
    questionId: normalizeIdentifier(payload.question_id ?? payload.id, String(questionIndex + 1)),
    stem: normalizeText(payload.content ?? payload.title, `题目 ${questionIndex + 1}`),
    answerMode,
    questionTypeText: getQuestionTypeName(answerMode),
    questionTagType: getQuestionTagType(answerMode),
    score: normalizeNumber(payload.score, 0),
    optionList
  }
}

export function normalizeExamDetail(rawPayload: unknown, fallbackExamId = ''): ExamDetailModel {
  const payload = normalizeObject(rawPayload)
  const normalizedQuestions = normalizeListFromPayload(payload.questions).map((question, questionIndex) => (
    normalizeExamQuestion(question, questionIndex)
  ))
  return {
    examId: normalizeIdentifier(payload.exam_id ?? payload.id, fallbackExamId),
    titleText: normalizeText(payload.title, '作业'),
    durationMinutes: Math.max(normalizeNumber(payload.duration, 60), 1),
    questions: normalizedQuestions
  }
}

export function createEmptyAnswer(question: ExamQuestionModel): ExamAnswerValue {
  return question?.answerMode === 'multipleChoice' ? [] : ''
}

export function cloneExamAnswer(answer: ExamAnswerValue): ExamAnswerValue {
  return Array.isArray(answer) ? [...answer] : answer
}

export function isExamAnswerFilled(answer: ExamAnswerValue): boolean {
  if (Array.isArray(answer)) return answer.length > 0
  if (typeof answer === 'string') return answer.trim().length > 0
  return answer !== null && answer !== undefined
}

export function questionKey(question: ExamQuestionModel | undefined): string {
  return String(question?.questionId ?? '')
}

export function buildExamAnswersDict(
  questions: ExamQuestionModel[],
  answers: ExamAnswerValue[]
): Record<string, ExamAnswerValue> {
  const answersDict: Record<string, ExamAnswerValue> = {}
  questions.forEach((question, index) => {
    const answer = answers[index]
    if (isExamAnswerFilled(answer)) {
      answersDict[question.questionId] = cloneExamAnswer(answer)
    }
  })
  return answersDict
}

export function buildAnswersFromServerDraft(
  questions: ExamQuestionModel[],
  draftAnswers: Record<string, ExamAnswerValue>
): ExamAnswerValue[] {
  return questions.map((question) => {
    const savedAnswer = draftAnswers[question.questionId]
    return savedAnswer === undefined
      ? createEmptyAnswer(question)
      : cloneExamAnswer(savedAnswer)
  })
}

export function normalizeServerDraft(rawPayload: unknown): ExamServerDraftModel {
  const payload = normalizeObject(rawPayload)
  const answersPayload = normalizeObject(payload.answers)
  const answers = Object.fromEntries(
    Object.entries(answersPayload).map(([key, value]) => [key, normalizeDraftAnswer(value)])
  )
  return {
    submitted: payload.submitted === true,
    hasDraft: payload.has_draft === true || payload.hasDraft === true,
    answers,
    answerCount: normalizeNumber(payload.answer_count ?? payload.answerCount, 0),
    savedAt: normalizeText(payload.saved_at ?? payload.savedAt)
  }
}

function normalizeDraftAnswer(value: unknown): ExamAnswerValue {
  if (Array.isArray(value)) {
    return value
      .map((item) => {
        if (typeof item === 'boolean' || typeof item === 'number') return item
        return normalizeText(item)
      })
      .filter(isExamAnswerFilled)
  }
  if (value === null || value === undefined) return ''
  if (typeof value === 'boolean' || typeof value === 'number') return value
  return normalizeText(value)
}

export function buildServerDraftPayload(
  questions: ExamQuestionModel[],
  answers: ExamAnswerValue[]
): Record<string, ExamAnswerValue> {
  return buildExamAnswersDict(questions, answers)
}

export function buildDraftPayloadFromServer(
  questions: ExamQuestionModel[],
  serverDraft: ExamServerDraftModel
): AnswerDraftPayload | null {
  if (!serverDraft.hasDraft || serverDraft.submitted) return null
  const restoredAnswers = buildAnswersFromServerDraft(questions, serverDraft.answers)
  return {
    answers: restoredAnswers,
    currentIndex: findFirstUnansweredIndex(restoredAnswers),
    markedQuestionIds: [],
    updatedAt: Date.parse(serverDraft.savedAt) || 0
  }
}

export function findFirstUnansweredIndex(answers: ExamAnswerValue[]): number {
  const unansweredIndex = answers.findIndex(answer => !isExamAnswerFilled(answer))
  return unansweredIndex >= 0 ? unansweredIndex : 0
}

export function buildUnansweredQuestionLabels(unansweredIndices: number[]): string {
  if (unansweredIndices.length === 0) return ''
  const labels = unansweredIndices.slice(0, 12).map(index => `第 ${index + 1} 题`)
  const suffix = unansweredIndices.length > labels.length
    ? `等 ${unansweredIndices.length} 题`
    : ''
  return [...labels, suffix].filter(Boolean).join('、')
}

export function buildSubmitConfirmMessage(
  totalCount: number,
  answeredCount: number,
  unansweredIndices: number[]
): string {
  if (unansweredIndices.length === 0) {
    return `已答完全部 ${totalCount} 道题。确定要提交作业吗？提交后不可修改。`
  }
  return [
    `已答 ${answeredCount} 道题，还有 ${unansweredIndices.length} 道题未作答。`,
    `未答题目：${buildUnansweredQuestionLabels(unansweredIndices)}。`,
    '确定要提交作业吗？提交后不可修改。'
  ].join('\n')
}

export function formatDraftTime(value: string): string {
  if (!value) return ''
  const parsedDate = new Date(value)
  if (Number.isNaN(parsedDate.getTime())) return ''
  return parsedDate.toLocaleString('zh-CN')
}

export function normalizeFeedbackRouteId(payload: unknown, fallbackExamId = ''): string {
  if (payload && typeof payload !== 'object') return normalizeIdentifier(payload, fallbackExamId)
  const payloadRecord = normalizeObject(payload)
  const feedbackReport = normalizeObject(payloadRecord.feedback_report)
  return normalizeIdentifier(
    feedbackReport.exam_id
    ?? feedbackReport.report_id
    ?? payloadRecord.exam_id
    ?? payloadRecord.report_id,
    fallbackExamId
  )
}

export function formatTime(seconds: number): string {
  if (seconds < 0) return '00:00:00'
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`
}
