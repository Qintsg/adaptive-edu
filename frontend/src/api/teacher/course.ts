/**
 * 教师端课程管理 API。
 *
 * :Project: adaptive-edu
 * :File: course.ts
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import request from '../index'

export interface TeacherCourseListParams {
  page?: number
  page_size?: number
  size?: number
  keyword?: string
  course_id?: number | string
}

export interface TeacherCoursePayload {
  id?: number | string
  course_id?: number | string
  name?: string
  course_name?: string
  description?: string
  course_description?: string
  is_public?: boolean | number | string
  created_at?: string | null
  teacher_name?: string | null
  student_count?: number | string
}

export interface TeacherCourseListResponse {
  courses?: TeacherCoursePayload[]
  results?: TeacherCoursePayload[]
  total?: number
  count?: number
}

export interface TeacherCourseMutationPayload {
  course_name: string
  course_description?: string
  archive?: File | null
  publish_class_id?: number | string | null
}

export interface TeacherCreatedCoursePayload extends TeacherCoursePayload {
  message?: string
}

/**
 * 获取我的课程列表。
 *
 * :param params: 查询参数。
 * :returns: 当前教师课程列表。
 */
export function getMyCourses(params: TeacherCourseListParams = {}): Promise<TeacherCourseListResponse> {
  return request.get<TeacherCourseListResponse>('/api/teacher/courses/my', { params })
}

/**
 * 获取课程详情。
 *
 * :param courseId: 课程 ID。
 * :returns: 课程详情。
 */
export function getCourseDetail(courseId: number | string): Promise<TeacherCoursePayload> {
  return request.get<TeacherCoursePayload>(`/api/teacher/courses/${courseId}`)
}

/**
 * 创建课程。
 *
 * :param data: 课程创建表单。
 * :returns: 创建结果。
 */
export function createCourse(data: TeacherCourseMutationPayload): Promise<TeacherCreatedCoursePayload> {
  const formData = new FormData()
  Object.entries(data).forEach(([key, value]) => {
    if (value !== undefined && value !== null) {
      formData.append(key, value)
    }
  })
  return request.post<TeacherCreatedCoursePayload>('/api/teacher/courses/create', formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  })
}

/**
 * 更新课程信息。
 *
 * :param courseId: 课程 ID。
 * :param data: 更新字段。
 * :returns: 更新结果。
 */
export function updateCourse(
  courseId: number | string,
  data: Omit<TeacherCourseMutationPayload, 'archive' | 'publish_class_id'>
): Promise<unknown> {
  return request.put(`/api/teacher/courses/${courseId}`, data)
}

/**
 * 删除课程。
 *
 * :param courseId: 课程 ID。
 * :returns: 删除结果。
 */
export function deleteCourse(courseId: number | string): Promise<unknown> {
  return request.delete(`/api/teacher/courses/${courseId}/delete`)
}

/**
 * 上传课程封面。
 *
 * :param courseId: 课程 ID。
 * :param file: 封面文件。
 * :returns: 上传结果。
 */
export function uploadCourseCover(courseId: number | string, file: File): Promise<unknown> {
  const formData = new FormData()
  formData.append('file', file)
  return request.post(`/api/teacher/courses/${courseId}/cover/upload`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  })
}

/**
 * 获取课程统计数据。
 *
 * :param courseId: 课程 ID。
 * :returns: 统计数据。
 */
export function getCourseStats(courseId: number | string): Promise<unknown> {
  return request.get(`/api/teacher/courses/${courseId}/statistics`)
}
