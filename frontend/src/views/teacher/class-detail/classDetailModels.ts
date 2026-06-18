/**
 * 班级详情页模型与归一化函数。
 *
 * :Project: adaptive-edu
 * :File: classDetailModels.ts
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import {
  asRecord,
  extractList,
  formatDateTime,
  normalizeIdentifier,
  normalizeNumber,
  normalizeText,
  type Identifier
} from '../teacherViewUtils'
import { escapeCsvCell } from '@/utils/csv'

export interface ClassInfo {
  id: Identifier | null
  name: string
  courses: CourseOption[]
}

export interface CourseOption {
  label: string
  value: Identifier
}

export interface ClassStats {
  totalStudents: number
  avgProgress: number
  weeklyActive: number
}

export interface StudentRow {
  id: Identifier
  name: string
  realName: string
  username: string
  studentId: string
  enrolledAt: string
  averageMasteryPercent: number
  classAverageMasteryPercent: number
  weakMasteryCount: number
  answerTotal: number
  answerAccuracy: number
  lastActiveAt: string
  lastActiveText: string
  riskLevel: 'low' | 'medium' | 'high'
  riskLabel: string
  riskReasons: string[]
  riskRank: number
}

export interface InvitationRow {
  id: Identifier
  code: string
  maxUses: number
  useCount: number
  isValid: boolean
  expiresAtText: string
  usageText: string
}

export interface AnnouncementRow {
  id: Identifier
  title: string
  content: string
  createdAt: string
}

export interface InviteForm {
  maxUses: number
  expiresDays: number
}

export interface AnnouncementForm {
  title: string
  content: string
}

export interface StudentResponse {
  students: StudentRow[]
  weeklyActive: number
  classAverageMasteryPercent: number
  currentCourseId: Identifier | null
  currentCourseName: string
  courseOptions: CourseOption[]
}

/**
 * 格式化相对时间。
 *
 * :param value: 时间文本。
 * :returns: 相对时间。
 */
export function formatRelativeTime(value: unknown): string {
  const timeText = normalizeText(value)
  if (!timeText) return '-'
  const date = new Date(timeText)
  if (Number.isNaN(date.getTime())) return '-'
  const diff = Math.floor((Date.now() - date.getTime()) / 1000 / 60)
  if (diff < 60) return `${Math.max(diff, 0)}分钟前`
  if (diff < 1440) return `${Math.floor(diff / 60)}小时前`
  return `${Math.floor(diff / 1440)}天前`
}

/**
 * 收敛班级详情。
 *
 * :param value: 后端班级详情。
 * :param classId: 路由班级 ID。
 * :returns: 班级详情。
 */
export function normalizeClassDetail(value: unknown, classId: Identifier | null): ClassInfo {
  const detail = asRecord(value)
  return {
    id: classId,
    name: normalizeText(detail.class_name ?? detail.name) || '班级',
    courses: normalizeCourseOptions(detail.courses)
  }
}

/**
 * 收敛课程选项。
 *
 * :param value: 后端课程列表。
 * :returns: 下拉选项。
 */
export function normalizeCourseOptions(value: unknown): CourseOption[] {
  return extractList(value, ['courses'])
    .map((rawCourse, index) => {
      const course = asRecord(rawCourse)
      const value = normalizeIdentifier(course.course_id ?? course.id, index)
      return {
        label: normalizeText(course.course_name ?? course.name) || `课程 ${index + 1}`,
        value: value ?? index
      }
    })
    .filter((course) => course.value !== null && course.value !== '')
}

/**
 * 收敛百分比字段。
 *
 * :param value: 百分比或 0-1 小数。
 * :returns: 百分比。
 */
export function normalizePercent(value: unknown): number {
  const rawValue = normalizeNumber(value)
  const percentage = rawValue <= 1 ? rawValue * 100 : rawValue
  return Math.max(0, Math.min(100, Math.round(percentage * 10) / 10))
}

/**
 * 读取学生风险等级。
 *
 * :param value: 后端风险 payload。
 * :returns: 风险等级。
 */
export function normalizeRiskLevel(value: unknown): 'low' | 'medium' | 'high' {
  const level = normalizeText(value)
  if (level === 'high' || level === 'medium' || level === 'low') return level
  return 'low'
}

/**
 * 风险等级排序权重。
 *
 * :param level: 风险等级。
 * :returns: 权重。
 */
export function getRiskRank(level: 'low' | 'medium' | 'high'): number {
  return { high: 3, medium: 2, low: 1 }[level]
}

/**
 * 收敛文本列表。
 *
 * :param value: 任意输入。
 * :returns: 文本列表。
 */
export function normalizeTextList(value: unknown): string[] {
  return Array.isArray(value)
    ? value.map((item) => normalizeText(item)).filter(Boolean)
    : []
}

/**
 * 收敛学生行。
 *
 * :param value: 后端学生 payload。
 * :param index: 回退序号。
 * :returns: 学生行。
 */
export function normalizeStudent(value: unknown, index: number): StudentRow {
  const student = asRecord(value)
  const risk = asRecord(student.risk)
  const riskLevel = normalizeRiskLevel(risk.level)
  const averageMasteryPercent = normalizePercent(student.average_mastery_percent ?? student.average_mastery)
  const classAverageMasteryPercent = normalizePercent(student.class_average_mastery_percent ?? student.class_average_mastery)
  const lastActiveAt = normalizeText(student.last_active_at)
  return {
    id: normalizeIdentifier(student.user_id ?? student.id, index) ?? index,
    name: normalizeText(student.real_name ?? student.username ?? student.name) || '未知',
    realName: normalizeText(student.real_name),
    username: normalizeText(student.username),
    studentId: normalizeText(student.student_id),
    enrolledAt: formatRelativeTime(student.enrolled_at),
    averageMasteryPercent,
    classAverageMasteryPercent,
    weakMasteryCount: normalizeNumber(student.weak_mastery_count),
    answerTotal: normalizeNumber(student.answer_total),
    answerAccuracy: normalizePercent(student.answer_accuracy),
    lastActiveAt,
    lastActiveText: lastActiveAt ? formatRelativeTime(lastActiveAt) : '暂无活动',
    riskLevel,
    riskLabel: normalizeText(risk.label) || '稳定',
    riskReasons: normalizeTextList(risk.reasons),
    riskRank: getRiskRank(riskLevel)
  }
}

/**
 * 收敛学生响应。
 *
 * :param value: 后端学生列表响应。
 * :returns: 学生响应。
 */
export function normalizeStudentResponse(value: unknown): StudentResponse {
  const payload = asRecord(value)
  const course = asRecord(payload.course)
  const students = extractList(value, ['profiles', 'students', 'results'])
    .map((student, index) => normalizeStudent(student, index))
  const hasWeeklyActive = payload.weekly_active !== null && payload.weekly_active !== undefined
  return {
    students,
    weeklyActive: hasWeeklyActive
      ? normalizeNumber(payload.weekly_active)
      : students.filter((student) => student.lastActiveAt).length,
    classAverageMasteryPercent: normalizePercent(payload.class_average_mastery_percent ?? payload.class_average_mastery),
    currentCourseId: normalizeIdentifier(course.course_id ?? payload.course_id),
    currentCourseName: normalizeText(course.course_name ?? payload.course_name),
    courseOptions: normalizeCourseOptions(payload.courses)
  }
}

/**
 * 构造学生画像概览 CSV 文本。
 *
 * :param students: 学生行。
 * :param className: 班级名。
 * :param courseName: 课程名。
 * :returns: CSV 文本。
 */
export function buildStudentProfilesCsv(students: StudentRow[], className: string, courseName: string): string {
  const rows = [
    ['班级', className],
    ['课程', courseName || '未指定课程'],
    [],
    ['姓名', '用户名', '学号', '平均掌握度', '班级均值', '薄弱项', '答题数', '正确率', '最近活跃', '风险等级', '风险原因'],
    ...students.map((student) => [
      student.realName || student.name,
      student.username,
      student.studentId,
      `${student.averageMasteryPercent}%`,
      `${student.classAverageMasteryPercent}%`,
      String(student.weakMasteryCount),
      String(student.answerTotal),
      `${student.answerAccuracy}%`,
      student.lastActiveText,
      student.riskLabel,
      student.riskReasons.join('；')
    ])
  ]
  return `\ufeff${rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n')}`
}

/**
 * 收敛邀请码。
 *
 * :param value: 后端邀请码 payload。
 * :param index: 回退序号。
 * :returns: 邀请码行。
 */
export function normalizeInvitation(value: unknown, index: number): InvitationRow {
  const invitation = asRecord(value)
  const maxUses = normalizeNumber(invitation.max_uses)
  const useCount = normalizeNumber(invitation.use_count)
  return {
    id: normalizeIdentifier(invitation.id ?? invitation.invitation_id, index) ?? index,
    code: normalizeText(invitation.code ?? invitation.invite_code),
    maxUses,
    useCount,
    isValid: invitation.is_valid !== false && invitation.is_active !== false,
    expiresAtText: normalizeText(invitation.expires_at) ? formatDateTime(invitation.expires_at) : '长期有效',
    usageText: maxUses > 0 ? `${useCount}/${maxUses} 次` : `${useCount} 次 / 不限`
  }
}

/**
 * 收敛邀请码列表。
 *
 * :param value: 后端邀请码响应。
 * :returns: 邀请码行列表。
 */
export function normalizeInvitationResponse(value: unknown): InvitationRow[] {
  return extractList(value, ['invitations', 'results'])
    .map((invitation, index) => normalizeInvitation(invitation, index))
}

/**
 * 收敛公告。
 *
 * :param value: 后端公告 payload。
 * :param index: 回退序号。
 * :returns: 公告行。
 */
export function normalizeAnnouncement(value: unknown, index: number): AnnouncementRow {
  const announcement = asRecord(value)
  return {
    id: normalizeIdentifier(announcement.id, index) ?? index,
    title: normalizeText(announcement.title) || `公告 ${index + 1}`,
    content: normalizeText(announcement.content) || '-',
    createdAt: formatRelativeTime(announcement.created_at ?? announcement.createdAt)
  }
}

/**
 * 收敛公告列表。
 *
 * :param value: 后端公告响应。
 * :returns: 公告行列表。
 */
export function normalizeAnnouncementResponse(value: unknown): AnnouncementRow[] {
  return extractList(value, ['announcements', 'results'])
    .map((announcement, index) => normalizeAnnouncement(announcement, index))
}
