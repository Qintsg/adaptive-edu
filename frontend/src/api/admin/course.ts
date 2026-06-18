/**
 * 管理端 - 课程管理 API。
 *
 * :Project: adaptive-edu
 * :File: course.ts
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import request from '../index'

export interface AdminCourseListParams {
  page?: number
  page_size?: number
  size?: number
  keyword?: string
  query?: string
  teacher_id?: number | string
  status?: string
}

export interface AdminCoursePayload {
  id?: number | string
  course_id?: number | string
  name?: string
  course_name?: string
  description?: string
  course_description?: string
  teacher_id?: number | string | null
  teacher_name?: string | null
  student_count?: number | string
  is_public?: boolean | number | string
  created_at?: string | null
}

export interface AdminCourseListResponse {
  courses?: AdminCoursePayload[]
  total?: number
}

export interface AdminCourseMutationPayload {
  course_name: string
  course_description?: string
  teacher_id?: number | string | null
  is_public?: boolean
}

/**
 * 获取所有课程列表。
 *
 * :param params: 查询参数。
 * :returns: 课程列表。
 */
export function getAllCourses(params: AdminCourseListParams): Promise<AdminCourseListResponse> {
  return request.get<AdminCourseListResponse>('/api/admin/courses', { params })
}

/**
 * 获取课程详情
 * @param {number} courseId - 课程ID
 * @returns {Promise<Object>} 课程详情
 */
export function getCourseDetail(courseId: number | string): Promise<AdminCoursePayload> {
  return request.get<AdminCoursePayload>(`/api/admin/courses/${courseId}`)
}

/**
 * 创建课程
 * @param {Object} data - 课程信息
 * @param {string} data.course_name - 课程名称
 * @param {string} [data.course_description] - 课程描述
 * @param {number} [data.teacher_id] - 负责教师ID
 * @returns {Promise<Object>} 创建结果
 */
export function createCourse(data: AdminCourseMutationPayload): Promise<unknown> {
  return request.post('/api/admin/courses/create', data)
}

/**
 * 更新课程信息
 * @param {number} courseId - 课程ID
 * @param {Object} data - 更新的课程信息
 * @returns {Promise<Object>} 更新结果
 */
export function updateCourse(courseId: number | string, data: AdminCourseMutationPayload): Promise<unknown> {
  return request.put(`/api/admin/courses/${courseId}`, data)
}

/**
 * 删除课程
 * @param {number} courseId - 课程ID
 * @returns {Promise<Object>} 删除结果
 */
export function deleteCourse(courseId: number | string): Promise<unknown> {
  return request.delete(`/api/admin/courses/${courseId}`)
}

/**
 * 分配课程教师
 * @param {number} courseId - 课程ID
 * @param {number} teacherId - 教师ID
 * @returns {Promise<Object>} 分配结果
 */
export function assignCourseTeacher(courseId: number | string, teacherId: number | string): Promise<unknown> {
  return request.post(`/api/admin/courses/${courseId}/assign-teacher`, {
    teacher_id: teacherId
  })
}

/**
 * 获取课程统计
 * @param {number} courseId - 课程ID
 * @returns {Promise<Object>} 统计数据
 */
export function getCourseStats(courseId: number | string): Promise<unknown> {
  return request.get(`/api/admin/courses/${courseId}/statistics`)
}
