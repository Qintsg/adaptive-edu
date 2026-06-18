/**
 * 课程详情页模型与归一化函数。
 *
 * :Project: adaptive-edu
 * :File: courseDetailModels.ts
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import {
  asRecord,
  extractList,
  extractTotal,
  formatDateTime,
  normalizeBoolean,
  normalizeIdentifier,
  normalizeNumber,
  normalizeText,
  stripHtml,
  type Identifier
} from '../teacherViewUtils'

export interface CourseInfo {
  id: Identifier | null
  name: string
  description: string
  isPublic: boolean
}

export interface CourseStats {
  classCount: number
  knowledgeCount: number
  questionCount: number
  examCount: number
}

export interface ClassRow {
  id: Identifier
  name: string
  studentCount: number
  semester: string
}

export interface KnowledgePointRow {
  id: Identifier
  name: string
  chapter: string
  difficulty: string
  description: string
}

export interface KnowledgeRelationRow {
  id: Identifier
  sourceKey: string
  sourceName: string
  targetKey: string
  targetName: string
  relationType: string
}

export interface QuestionRow {
  id: Identifier
  content: string
  typeName: string
  difficultyText: string
  knowledgePointName: string
}

export interface ExamRow {
  id: Identifier
  title: string
  examType: string
  totalScore: number
  statusText: string
  statusTagType: 'success' | 'info' | 'warning'
}

export interface ClassForm {
  name: string
  semester: string
}

export interface PaginatedRows<Row> {
  items: Row[]
  total: number
}

/**
 * 收敛课程详情。
 *
 * :param value: 后端课程 payload。
 * :param fallbackId: 回退课程 ID。
 * :returns: 课程信息。
 */
export function normalizeCourseInfo(value: unknown, fallbackId: Identifier | null): CourseInfo {
  const course = asRecord(value)
  return {
    id: normalizeIdentifier(course.course_id ?? course.id, fallbackId),
    name: normalizeText(course.course_name ?? course.name) || '课程详情',
    description: normalizeText(course.course_description ?? course.description),
    isPublic: normalizeBoolean(course.is_public)
  }
}

/**
 * 收敛班级摘要。
 *
 * :param value: 后端班级 payload。
 * :param index: 回退序号。
 * :returns: 班级行。
 */
export function normalizeClassSummary(value: unknown, index: number): ClassRow {
  const classItem = asRecord(value)
  return {
    id: normalizeIdentifier(classItem.class_id ?? classItem.id, index) ?? index,
    name: normalizeText(classItem.name ?? classItem.class_name) || '未命名班级',
    studentCount: normalizeNumber(classItem.student_count ?? classItem.studentCount),
    semester: normalizeText(classItem.semester) || '-'
  }
}

/**
 * 收敛知识点。
 *
 * :param value: 后端知识点 payload。
 * :param index: 回退序号。
 * :returns: 知识点行。
 */
export function normalizeKnowledgePoint(value: unknown, index: number): KnowledgePointRow {
  const point = asRecord(value)
  return {
    id: normalizeIdentifier(point.id ?? point.point_id, index) ?? index,
    name: normalizeText(point.name ?? point.point_name) || `知识点 ${index + 1}`,
    chapter: normalizeText(point.chapter_number ?? point.chapter) || '-',
    difficulty: normalizeText(point.difficulty_display ?? point.difficulty) || '-',
    description: normalizeText(point.description) || '-'
  }
}

/**
 * 收敛知识关系。
 *
 * :param value: 后端关系 payload。
 * :param index: 回退序号。
 * :returns: 知识关系。
 */
export function normalizeKnowledgeRelation(value: unknown, index: number): KnowledgeRelationRow {
  const relation = asRecord(value)
  return {
    id: normalizeIdentifier(relation.id ?? relation.relation_id, index) ?? index,
    sourceKey: String(normalizeIdentifier(relation.source_id ?? relation.source ?? relation.pre_point_id ?? relation.pre_point) ?? ''),
    sourceName: normalizeText(relation.source ?? relation.pre_point),
    targetKey: String(normalizeIdentifier(relation.target_id ?? relation.target ?? relation.post_point_id ?? relation.post_point) ?? ''),
    targetName: normalizeText(relation.target ?? relation.post_point),
    relationType: normalizeText(relation.relation_type) || 'prerequisite'
  }
}

/**
 * 收敛题目摘要。
 *
 * :param value: 后端题目 payload。
 * :param index: 回退序号。
 * :returns: 题目行。
 */
export function normalizeQuestionSummary(value: unknown, index: number): QuestionRow {
  const question = asRecord(value)
  return {
    id: normalizeIdentifier(question.question_id ?? question.id, index) ?? index,
    content: stripHtml(question.content) || `题目 ${index + 1}`,
    typeName: normalizeText(question.type_name ?? question.question_type_display ?? question.question_type ?? question.type) || '-',
    difficultyText: normalizeText(question.difficulty_display ?? question.difficulty) || '-',
    knowledgePointName: normalizeText(question.knowledge_point_name) || '-'
  }
}

/**
 * 收敛作业状态。
 *
 * :param value: 后端状态。
 * :returns: 状态展示。
 */
export function mapExamStatus(value: unknown): { text: string; tagType: 'success' | 'info' | 'warning' } {
  const status = normalizeText(value)
  if (status === 'published') return { text: '已发布', tagType: 'success' }
  if (status === 'ended' || status === 'closed') return { text: '已结束', tagType: 'info' }
  return { text: '草稿', tagType: 'info' }
}

/**
 * 收敛作业摘要。
 *
 * :param value: 后端作业 payload。
 * :param index: 回退序号。
 * :returns: 作业行。
 */
export function normalizeExamSummary(value: unknown, index: number): ExamRow {
  const exam = asRecord(value)
  const statusDisplay = mapExamStatus(exam.status)
  return {
    id: normalizeIdentifier(exam.exam_id ?? exam.id, index) ?? index,
    title: normalizeText(exam.title ?? exam.exam_name ?? exam.name) || `作业 ${index + 1}`,
    examType: normalizeText(exam.exam_type_display ?? exam.exam_type ?? exam.type) || '-',
    totalScore: normalizeNumber(exam.total_score),
    statusText: statusDisplay.text,
    statusTagType: statusDisplay.tagType
  }
}

/**
 * 从响应收敛分页列表。
 *
 * :param value: 后端响应。
 * :param keys: 列表字段名。
 * :param mapper: 行映射函数。
 * :returns: 分页行。
 */
export function normalizePaginatedRows<Row>(
  value: unknown,
  keys: string[],
  mapper: (item: unknown, index: number) => Row
): PaginatedRows<Row> {
  const items = extractList(value, keys).map((item, index) => mapper(item, index))
  return { items, total: extractTotal(value, items.length) }
}

/**
 * 格式化课程详情中的创建时间。
 *
 * :param value: 时间值。
 * :returns: 日期时间。
 */
export function formatCourseDate(value: unknown): string {
  return formatDateTime(value)
}
