/**
 * 教师端作业管理 DTO 与归一化工具。
 *
 * :Project: adaptive-edu
 * :File: examManageModels.ts
 * :Author: Qintsg
 * :Date: 2026-06-16
 */
import type { ExamIdentifier } from '@/api/teacher/exam'

export type UnknownRecord = Record<string, unknown>
export type EntityId = ExamIdentifier
export type OptionalEntityId = EntityId | null
export type StatusTagType = 'success' | 'warning' | 'info' | 'error'
export type QuestionTagType = 'info' | 'warning' | 'success' | 'error'

export interface ExamStatusDisplay {
  text: string
  tagType: StatusTagType
}

export interface ExamSummary {
  id: EntityId
  title: string
  examType: string
  examTypeText: string
  totalScore: number
  durationMinutes: number
  status: string
  statusText: string
  statusTagType: StatusTagType
  isDraft: boolean
  isPublished: boolean
  questionIds: EntityId[]
  targetClassId: OptionalEntityId
  passScore: number
  startTimeValue: string | null
  endTimeValue: string | null
  startTimeText: string
  endTimeText: string
  submissionCount: number
  description: string
  createdAtText: string
}

export interface ClassSummary {
  id: EntityId
  name: string
}

export interface QuestionSummary {
  id: EntityId
  content: string
  contentPreview: string
  type: string
  typeText: string
  typeTag: QuestionTagType
  score: number
  searchText: string
}

export interface ExamDetail {
  title: string
  examTypeText: string
  totalScore: number
  passScore: number
  durationMinutes: number
  statusText: string
  statusTagType: StatusTagType
  questionCount: number
  createdAtText: string
  description: string
  questions: QuestionSummary[]
}

export interface ExamPagination {
  page: number
  pageSize: number
}

export interface CreateExamForm {
  title: string
  exam_type: string
  target_class: OptionalEntityId
  duration: number
  total_score: number
  pass_score: number
  questions: EntityId[]
  description: string
  publish_after_create: boolean
  start_time: string | null
  end_time: string | null
}

export interface ExamMutationPayload extends Record<string, unknown> {
  course_id: number
  title: string
  exam_type: string
  target_class?: EntityId
  questions: EntityId[]
  duration: number
  total_score: number
  pass_score: number
  description?: string
  start_time?: string
  end_time?: string
}

export interface CreatedExamPayload {
  exam_id?: EntityId
  id?: EntityId
  title?: string
}

export const isRecord = (value: unknown): value is UnknownRecord => {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

export const normalizeText = (value: unknown): string => {
  if (value === null || value === undefined) return ''
  return String(value).trim()
}

export const normalizeNumber = (value: unknown, fallback = 0): number => {
  const parsedValue = Number(value)
  return Number.isFinite(parsedValue) ? parsedValue : fallback
}

export const normalizeIdentifier = (value: unknown): OptionalEntityId => {
  const normalizedText = normalizeText(value)
  if (!normalizedText) return null
  const parsedValue = Number(normalizedText)
  return Number.isFinite(parsedValue) ? parsedValue : normalizedText
}

export const normalizeIdentifierList = (value: unknown): EntityId[] => {
  return Array.isArray(value)
    ? value.map((item) => normalizeIdentifier(item)).filter((item): item is EntityId => item !== null)
    : []
}

export const formatDateTime = (value: unknown): string => {
  const normalizedText = normalizeText(value)
  if (!normalizedText) return '-'
  const parsedDate = new Date(normalizedText)
  return Number.isNaN(parsedDate.getTime()) ? normalizedText : parsedDate.toLocaleString('zh-CN')
}

export const buildDefaultExamDetail = (): ExamDetail => ({
  title: '',
  examTypeText: '-',
  totalScore: 0,
  passScore: 0,
  durationMinutes: 0,
  statusText: '草稿',
  statusTagType: 'info',
  questionCount: 0,
  createdAtText: '-',
  description: '',
  questions: []
})

export const normalizeListFromPayload = <T>(
  value: unknown,
  key: string,
  mapper: (item: unknown, index: number) => T
): T[] => {
  const payload = isRecord(value) ? value : {}
  const sourceList = Array.isArray(payload[key])
    ? payload[key]
    : Array.isArray(value)
      ? value
      : []
  return sourceList.map((item, index) => mapper(item, index))
}

export const normalizePaginatedList = <T>(
  value: unknown,
  key: string,
  mapper: (item: unknown, index: number) => T
): { items: T[]; total: number } => {
  const items = normalizeListFromPayload(value, key, mapper)
  const payload = isRecord(value) ? value : {}
  return { items, total: normalizeNumber(payload.total, items.length) }
}

export const examTypeLabel = (type: unknown): string => {
  const examType = normalizeText(type)
  const labelMap: Record<string, string> = {
    chapter: '章节测试',
    midterm: '期中作业',
    final: '期末作业',
    quiz: '随堂小测',
    practice: '练习'
  }
  return labelMap[examType] || examType || '-'
}

export const questionTypeName = (type: string): string => ({
  single: '单选',
  single_choice: '单选',
  multiple: '多选',
  multiple_choice: '多选',
  true_false: '判断',
  judge: '判断',
  fill_blank: '填空',
  fill: '填空',
  short_answer: '简答',
  essay: '简答'
}[type] || '未知')

export const questionTagType = (type: string): QuestionTagType => {
  const tagMap: Record<string, QuestionTagType> = {
    single: 'info',
    single_choice: 'info',
    multiple: 'warning',
    multiple_choice: 'warning',
    true_false: 'success',
    judge: 'success',
    fill_blank: 'info',
    fill: 'info',
    short_answer: 'error',
    essay: 'error'
  }
  return tagMap[type] || 'info'
}

export const mapExamStatus = (value: string): ExamStatusDisplay => {
  if (value === 'published') return { text: '进行中', tagType: 'success' }
  if (value === 'graded') return { text: '已批改', tagType: 'success' }
  if (value === 'closed' || value === 'ended') return { text: '已结束', tagType: 'warning' }
  return { text: '草稿', tagType: 'info' }
}

export const resolveExamStatusDisplay = (exam: UnknownRecord, fallbackStatus: string): ExamStatusDisplay => {
  if (fallbackStatus !== 'published') return mapExamStatus(fallbackStatus)
  const now = Date.now()
  const startTime = normalizeText(exam.start_time)
  const endTime = normalizeText(exam.end_time)
  if (startTime && new Date(startTime).getTime() > now) return { text: '未开始', tagType: 'info' }
  if (endTime && new Date(endTime).getTime() < now) return { text: '已截止', tagType: 'warning' }
  return { text: '进行中', tagType: 'success' }
}

export const sanitizeQuestionPreview = (value: unknown): string => {
  const plainText = normalizeText(value).replace(/<[^>]+>/g, '')
  return plainText.length > 80 ? `${plainText.slice(0, 80)}...` : plainText
}

export const normalizeExamSummary = (value: unknown, index: number): ExamSummary => {
  const exam = isRecord(value) ? value : {}
  const status = normalizeText(exam.status) || 'draft'
  const statusDisplay = resolveExamStatusDisplay(exam, status)
  const questionIds = normalizeIdentifierList(exam.question_ids)
  const startTimeValue = normalizeText(exam.start_time) || null
  const endTimeValue = normalizeText(exam.end_time) || null
  return {
    id: normalizeIdentifier(exam.exam_id ?? exam.id) ?? index,
    title: normalizeText(exam.title ?? exam.exam_name) || `作业 ${index + 1}`,
    examType: normalizeText(exam.exam_type ?? exam.type) || 'chapter',
    examTypeText: examTypeLabel(exam.exam_type ?? exam.type ?? 'chapter'),
    totalScore: normalizeNumber(exam.total_score),
    durationMinutes: normalizeNumber(exam.duration),
    status,
    statusText: statusDisplay.text,
    statusTagType: statusDisplay.tagType,
    isDraft: status === 'draft',
    isPublished: status === 'published',
    questionIds,
    targetClassId: normalizeIdentifier(exam.target_class),
    passScore: normalizeNumber(exam.pass_score, 60),
    startTimeValue,
    endTimeValue,
    startTimeText: formatDateTime(startTimeValue),
    endTimeText: formatDateTime(endTimeValue),
    submissionCount: normalizeNumber(exam.submission_count),
    description: normalizeText(exam.description),
    createdAtText: formatDateTime(exam.created_at)
  }
}

export const normalizeClassSummary = (value: unknown, index: number): ClassSummary => {
  const classItem = isRecord(value) ? value : {}
  return {
    id: normalizeIdentifier(classItem.class_id ?? classItem.id) ?? index,
    name: normalizeText(classItem.class_name ?? classItem.name) || `班级 ${index + 1}`
  }
}

export const normalizeQuestionSummary = (value: unknown, index: number): QuestionSummary => {
  const question = isRecord(value) ? value : {}
  const type = normalizeText(question.question_type ?? question.type)
  const content = normalizeText(question.content ?? question.question_content ?? question.title) || `题目 ${index + 1}`
  return {
    id: normalizeIdentifier(question.question_id ?? question.id) ?? index,
    content,
    contentPreview: sanitizeQuestionPreview(content),
    type,
    typeText: questionTypeName(type),
    typeTag: questionTagType(type),
    score: normalizeNumber(question.score),
    searchText: content.toLowerCase()
  }
}

export const normalizeExamDetail = (value: unknown): ExamDetail => {
  const exam = isRecord(value) ? value : {}
  const normalizedQuestions = normalizeListFromPayload(exam, 'questions', (question, index) => normalizeQuestionSummary(question, index))
  const status = normalizeText(exam.status) || 'draft'
  const statusDisplay = resolveExamStatusDisplay(exam, status)
  return {
    title: normalizeText(exam.title ?? exam.exam_title) || '作业详情',
    examTypeText: examTypeLabel(exam.exam_type ?? exam.type ?? 'chapter'),
    totalScore: normalizeNumber(exam.total_score),
    passScore: normalizeNumber(exam.pass_score, 60),
    durationMinutes: normalizeNumber(exam.duration),
    statusText: statusDisplay.text,
    statusTagType: statusDisplay.tagType,
    questionCount: normalizeNumber(exam.question_count, normalizedQuestions.length),
    createdAtText: formatDateTime(exam.created_at),
    description: normalizeText(exam.description),
    questions: normalizedQuestions
  }
}
