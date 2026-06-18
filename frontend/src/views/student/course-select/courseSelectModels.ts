/**
 * 学生课程选择页视图模型。
 *
 * :Project: adaptive-edu
 * :File: courseSelectModels.ts
 * :Author: Qintsg
 * :Date: 2026-06-13
 */
import { asRecord, extractList, normalizeIdentifier, normalizeNumber, normalizeText, type Identifier } from '../studentViewUtils'

export interface CourseSelectionItem {
  id: Identifier
  name: string
  classId: Identifier | null
  className: string
  coverUrl: string
  teacherName: string
  term: string
  knowledgeCount: number
  resourceCount: number
  completedNodes: number
  totalNodes: number
  progressRate: number
  selectionKey: string
}

export interface CourseListModel {
  items: CourseSelectionItem[]
  currentCourseId: Identifier | null
  currentClassId: Identifier | null
}

/**
 * 构造课程选择 key。
 *
 * :param courseId: 课程 ID。
 * :param classId: 班级 ID。
 * :param index: 回退下标。
 * :returns: 选择 key。
 */
export function buildCourseSelectionKey(courseId: Identifier | null, classId: Identifier | null, index: number): string {
  return `${courseId ?? index}::${classId ?? 'none'}`
}

/**
 * 收敛课程摘要。
 *
 * :param value: 原始课程。
 * :param index: 回退下标。
 * :returns: 课程项。
 */
export function normalizeCourseSummary(value: unknown, index: number): CourseSelectionItem {
  const course = asRecord(value)
  const courseId = normalizeIdentifier(course.course_id ?? course.id, index) ?? index
  const classId = normalizeIdentifier(course.class_id ?? course.class_obj_id)
  const totalNodes = Math.max(0, Math.round(normalizeNumber(course.total_nodes)))
  const rawCompletedNodes = Math.max(0, Math.round(normalizeNumber(course.completed_nodes)))
  const completedNodes = totalNodes > 0 ? Math.min(totalNodes, rawCompletedNodes) : rawCompletedNodes
  return {
    id: courseId,
    name: normalizeText(course.course_name ?? course.name) || '未命名课程',
    classId,
    className: normalizeText(course.class_name ?? course.class_obj_name),
    coverUrl: normalizeText(course.course_cover ?? course.cover),
    teacherName: normalizeText(course.teacher_name),
    term: normalizeText(course.term ?? course.semester) || '未设置学期',
    knowledgeCount: Math.max(0, Math.round(normalizeNumber(course.knowledge_count))),
    resourceCount: Math.max(0, Math.round(normalizeNumber(course.resource_count))),
    completedNodes,
    totalNodes,
    progressRate: normalizeProgressRate(course.progress_rate ?? course.progress),
    selectionKey: buildCourseSelectionKey(courseId, classId, index)
  }
}

/**
 * 收敛课程列表响应。
 *
 * :param value: 课程列表响应。
 * :returns: 课程列表与当前课程。
 */
export function normalizeCourseListResponse(value: unknown): CourseListModel {
  const payload = asRecord(value)
  return {
    items: extractList(value, ['courses']).map((course, index) => normalizeCourseSummary(course, index)),
    currentCourseId: normalizeIdentifier(payload.current_course_id),
    currentClassId: normalizeIdentifier(payload.current_class_id)
  }
}

/**
 * 过滤课程列表。
 *
 * :param courses: 原始课程列表。
 * :param searchKeyword: 搜索关键词。
 * :param termFilter: 学期筛选。
 * :returns: 过滤后的课程列表。
 */
export function filterCourseSelections(
  courses: CourseSelectionItem[],
  searchKeyword: string,
  termFilter: string
): CourseSelectionItem[] {
  const keyword = normalizeSearchText(searchKeyword)
  const term = normalizeText(termFilter)
  return courses.filter((course) => {
    const matchesTerm = !term || course.term === term
    if (!matchesTerm) return false
    if (!keyword) return true

    const haystack = normalizeSearchText([
      course.name,
      course.className,
      course.teacherName,
      course.term,
      String(course.id)
    ].join(' '))
    return haystack.includes(keyword)
  })
}

/**
 * 构造学期筛选选项。
 *
 * :param courses: 课程列表。
 * :returns: Naive Select 选项。
 */
export function buildTermOptions(courses: CourseSelectionItem[]): Array<{ label: string; value: string }> {
  const terms = Array.from(new Set(
    courses.map((course) => course.term).filter((term) => term && term !== '未设置学期')
  ))
  return [
    { label: '全部学期', value: '' },
    ...terms.map((term) => ({ label: term, value: term }))
  ]
}

/**
 * 格式化课程进度百分比。
 *
 * :param progressRate: 0 到 1 之间的进度。
 * :returns: 百分比整数。
 */
export function formatProgressPercent(progressRate: number): number {
  return Math.max(0, Math.min(100, Math.round(progressRate * 100)))
}

/**
 * 归一化进度。
 *
 * :param value: 后端进度字段。
 * :returns: 0 到 1 之间的进度。
 */
function normalizeProgressRate(value: unknown): number {
  const rawValue = normalizeNumber(value)
  const rateValue = rawValue > 1 ? rawValue / 100 : rawValue
  return Math.max(0, Math.min(1, rateValue))
}

/**
 * 归一化搜索文本。
 *
 * :param value: 搜索文本。
 * :returns: 小写搜索文本。
 */
function normalizeSearchText(value: unknown): string {
  return normalizeText(value).toLowerCase()
}
