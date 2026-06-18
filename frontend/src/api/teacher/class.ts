/**
 * 教师端班级管理 API。
 *
 * :Project: adaptive-edu
 * :File: class.ts
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import request from '../index'

export interface TeacherClassListParams {
  page?: number
  page_size?: number
  size?: number
  keyword?: string
  course_id?: number | string
}

export interface TeacherClassPayload {
  id?: number | string
  class_id?: number | string
  name?: string
  class_name?: string
  course_id?: number | string | null
  course_name?: string | null
  description?: string | null
  semester?: string | null
  student_count?: number | string
  invite_code?: string | null
  teacher_name?: string | null
  created_at?: string | null
  weekly_active?: number | string
  courses?: unknown[]
}

export interface TeacherClassListResponse {
  classes?: TeacherClassPayload[]
  results?: TeacherClassPayload[]
  total?: number
  count?: number
}

export interface TeacherClassMutationPayload {
  class_name: string
  course_id?: number | string | null
  description?: string
  semester?: string
}

export interface TeacherStudentPayload {
  id?: number | string
  user_id?: number | string
  username?: string
  real_name?: string
  name?: string
  student_id?: string
  enrolled_at?: string | null
}

export interface TeacherClassStudentProfileRiskPayload {
  level?: 'low' | 'medium' | 'high'
  label?: string
  reasons?: string[]
}

export interface TeacherClassStudentProfilePayload extends TeacherStudentPayload {
  ability_score?: Record<string, unknown> | null
  habit_preference?: Record<string, unknown> | null
  knowledge_mastery?: unknown[]
  average_mastery?: number | string
  average_mastery_percent?: number | string
  class_average_mastery?: number | string
  class_average_mastery_percent?: number | string
  weak_mastery_count?: number | string
  answer_total?: number | string
  answer_accuracy?: number | string
  last_active_at?: string | null
  risk?: TeacherClassStudentProfileRiskPayload
}

export interface TeacherClassStudentProfileResponse {
  class_id?: number | string
  class_name?: string
  course?: {
    course_id?: number | string
    course_name?: string
  } | null
  courses?: unknown[]
  class_average_mastery?: number | string
  class_average_mastery_percent?: number | string
  weekly_active?: number | string
  profiles?: TeacherClassStudentProfilePayload[]
  students?: TeacherClassStudentProfilePayload[]
  results?: TeacherClassStudentProfilePayload[]
}

export interface TeacherStudentListResponse {
  students?: TeacherStudentPayload[]
  results?: TeacherStudentPayload[]
  total?: number
  count?: number
  weekly_active?: number | string
}

export interface TeacherInvitationPayload {
  id?: number | string
  invitation_id?: number | string
  code?: string
  invite_code?: string
  max_uses?: number | string
  use_count?: number | string
  is_active?: boolean
  is_valid?: boolean
  expires_at?: string | null
}

export interface TeacherInvitationListResponse {
  invitations?: TeacherInvitationPayload[]
  results?: TeacherInvitationPayload[]
}

export interface TeacherInvitationMutationPayload {
  class_id: number | string | null
  max_uses?: number
  expires_at?: string
  expires_days?: number
}

export interface TeacherAnnouncementPayload {
  id?: number | string
  title?: string
  content?: string
  created_at?: string | null
  createdAt?: string | null
}

export interface TeacherAnnouncementListResponse {
  announcements?: TeacherAnnouncementPayload[]
  results?: TeacherAnnouncementPayload[]
}

export interface TeacherAnnouncementMutationPayload {
  title: string
  content: string
}

/**
 * 获取我的班级列表。
 *
 * :param params: 查询参数。
 * :returns: 班级列表。
 */
export function getMyClasses(params: TeacherClassListParams = {}): Promise<TeacherClassListResponse> {
  return request.get<TeacherClassListResponse>('/api/teacher/classes/my', { params })
}

/**
 * 获取班级详情。
 *
 * :param classId: 班级 ID。
 * :returns: 班级详情。
 */
export function getClassDetail(classId: number | string): Promise<TeacherClassPayload> {
  return request.get<TeacherClassPayload>(`/api/teacher/classes/${classId}`)
}

/**
 * 创建班级。
 *
 * :param data: 班级信息。
 * :returns: 创建结果。
 */
export function createClass(data: TeacherClassMutationPayload): Promise<unknown> {
  return request.post('/api/teacher/classes/create', data)
}

/**
 * 更新班级信息。
 *
 * :param classId: 班级 ID。
 * :param data: 更新字段。
 * :returns: 更新结果。
 */
export function updateClass(classId: number | string, data: TeacherClassMutationPayload): Promise<unknown> {
  return request.put(`/api/teacher/classes/${classId}`, data)
}

/**
 * 删除班级。
 *
 * :param classId: 班级 ID。
 * :returns: 删除结果。
 */
export function deleteClass(classId: number | string): Promise<unknown> {
  return request.delete(`/api/teacher/classes/${classId}/delete`)
}

/**
 * 发布课程到班级。
 *
 * :param classId: 班级 ID。
 * :param data: 发布信息。
 * :returns: 发布结果。
 */
export function publishCourse(classId: number | string, data: { course_id: number | string }): Promise<unknown> {
  return request.post(`/api/teacher/classes/${classId}/publish-course`, data)
}

/**
 * 获取班级学生列表。
 *
 * :param classId: 班级 ID。
 * :param params: 查询参数。
 * :returns: 学生列表。
 */
export function getClassStudents(
  classId: number | string,
  params: TeacherClassListParams = {}
): Promise<TeacherStudentListResponse> {
  return request.get<TeacherStudentListResponse>(`/api/teacher/classes/${classId}/students`, { params })
}

/**
 * 移除班级学生。
 *
 * :param classId: 班级 ID。
 * :param studentId: 学生 ID。
 * :returns: 移除结果。
 */
export function removeStudent(classId: number | string, studentId: number | string): Promise<unknown> {
  return request.delete(`/api/teacher/classes/${classId}/students/${studentId}`)
}

/**
 * 获取班级邀请码列表。
 *
 * :param classId: 班级 ID。
 * :returns: 邀请码列表。
 */
export function getInvitations(classId: number | string | null): Promise<TeacherInvitationListResponse> {
  return request.get<TeacherInvitationListResponse>(`/api/teacher/classes/${classId}/invitations`)
}

/**
 * 生成邀请码。
 *
 * :param data: 邀请码配置。
 * :returns: 邀请码。
 */
export function generateInvitation(data: TeacherInvitationMutationPayload): Promise<TeacherInvitationPayload> {
  return request.post<TeacherInvitationPayload>('/api/teacher/invitations/generate', data)
}

/**
 * 删除邀请码。
 *
 * :param invitationId: 邀请码 ID。
 * :returns: 删除结果。
 */
export function deleteInvitation(invitationId: number | string): Promise<unknown> {
  return request.delete(`/api/teacher/invitations/${invitationId}`)
}

/**
 * 获取班级学生画像列表。
 *
 * :param classId: 班级 ID。
 * :param params: 查询参数。
 * :returns: 学生画像列表。
 */
export function getStudentProfiles(
  classId: number | string,
  params: TeacherClassListParams = {}
): Promise<TeacherClassStudentProfileResponse> {
  return request.get<TeacherClassStudentProfileResponse>(`/api/teacher/classes/${classId}/student-profiles`, { params })
}

/**
 * 获取单个学生画像详情。
 *
 * :param _classId: 班级 ID，保留用于调用兼容。
 * :param studentId: 学生 ID。
 * :param courseId: 课程 ID。
 * :returns: 学生画像详情。
 */
export function getStudentProfileDetail(
  _classId: number | string | null,
  studentId: number | string,
  courseId?: number | string | null
): Promise<Record<string, unknown>> {
  const params: Record<string, number | string> = {}
  if (courseId) params.course_id = courseId
  return request.get<Record<string, unknown>>(`/api/teacher/students/${studentId}/profile`, { params })
}

/**
 * 获取班级学习进度统计。
 *
 * :param classId: 班级 ID。
 * :returns: 进度统计。
 */
export function getClassProgress(classId: number | string): Promise<unknown> {
  return request.get(`/api/teacher/classes/${classId}/progress`)
}

/**
 * 获取班级公告列表。
 *
 * :param classId: 班级 ID。
 * :returns: 公告列表。
 */
export function getAnnouncements(classId: number | string | null): Promise<TeacherAnnouncementListResponse> {
  return request.get<TeacherAnnouncementListResponse>(`/api/teacher/classes/${classId}/announcements`)
}

/**
 * 创建班级公告。
 *
 * :param classId: 班级 ID。
 * :param data: 公告内容。
 * :returns: 创建结果。
 */
export function createAnnouncement(
  classId: number | string | null,
  data: TeacherAnnouncementMutationPayload
): Promise<unknown> {
  return request.post(`/api/teacher/classes/${classId}/announcements`, data)
}

/**
 * 更新班级公告。
 *
 * :param announcementId: 公告 ID。
 * :param data: 公告内容。
 * :returns: 更新结果。
 */
export function updateAnnouncement(
  announcementId: number | string,
  data: TeacherAnnouncementMutationPayload
): Promise<unknown> {
  return request.put(`/api/teacher/announcements/${announcementId}`, data)
}

/**
 * 删除班级公告。
 *
 * :param announcementId: 公告 ID。
 * :returns: 删除结果。
 */
export function deleteAnnouncement(announcementId: number | string): Promise<unknown> {
  return request.delete(`/api/teacher/announcements/${announcementId}`)
}
