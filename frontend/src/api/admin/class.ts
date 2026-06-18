/**
 * 管理端 - 班级管理 API。
 *
 * :Project: adaptive-edu
 * :File: class.ts
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import request from '../index'

export interface AdminClassListParams {
  page?: number
  page_size?: number
  size?: number
  keyword?: string
  query?: string
  teacher_id?: number | string
  course_id?: number | string
}

export interface AdminClassPayload {
  id?: number | string
  class_id?: number | string
  name?: string
  class_name?: string
  course?: string
  course_name?: string
  course_id?: number | string | null
  teacher_name?: string | null
  student_count?: number | string
  created_at?: string | null
  description?: string | null
}

export interface AdminClassListResponse {
  classes?: AdminClassPayload[]
  total?: number
}

export interface AdminClassMutationPayload {
  class_name: string
  course_id?: number | string | null
  description?: string
}

/**
 * 获取班级列表。
 *
 * :param params: 查询参数。
 * :returns: 班级列表。
 */
export function getClassList(params: AdminClassListParams): Promise<AdminClassListResponse> {
  return request.get<AdminClassListResponse>('/api/admin/classes', { params })
}

/**
 * 获取班级详情
 * @param {number} classId - 班级ID
 * @returns {Promise<Object>} 班级详情
 */
export function getClassDetail(classId: number | string): Promise<AdminClassPayload> {
  return request.get<AdminClassPayload>(`/api/admin/classes/${classId}`)
}

/**
 * 创建班级
 * @param {Object} data - 班级信息
 * @param {string} data.class_name - 班级名称
 * @param {number} [data.course_id] - 关联课程ID
 * @param {number} [data.teacher_id] - 负责教师ID
 * @returns {Promise<Object>} 创建结果
 */
export function createClass(data: AdminClassMutationPayload): Promise<unknown> {
  return request.post('/api/admin/classes/create', data)
}

/**
 * 更新班级信息
 * @param {number} classId - 班级ID
 * @param {Object} data - 更新的班级信息
 * @returns {Promise<Object>} 更新结果
 */
export function updateClass(classId: number | string, data: AdminClassMutationPayload): Promise<unknown> {
  return request.put(`/api/admin/classes/${classId}`, data)
}

/**
 * 删除班级
 * @param {number} classId - 班级ID
 * @returns {Promise<Object>} 删除结果
 */
export function deleteClass(classId: number | string): Promise<unknown> {
  return request.delete(`/api/admin/classes/${classId}`)
}

/**
 * 获取班级学生列表
 * @param {number} classId - 班级ID
 * @param {Object} [params] - 查询参数
 * @returns {Promise<Object>} 学生列表
 */
export function getClassStudents(classId: number | string, params = {}): Promise<unknown> {
  return request.get(`/api/admin/classes/${classId}/students`, { params })
}

/**
 * 添加学生到班级
 * @param {number} classId - 班级ID
 * @param {Array<number>} studentIds - 学生ID列表
 * @returns {Promise<Object>} 添加结果
 */
export function addStudentsToClass(classId: number | string, studentIds: Array<number | string>): Promise<unknown> {
  return request.post(`/api/admin/classes/${classId}/students/add`, {
    student_ids: studentIds
  })
}

/**
 * 从班级移除学生
 * @param {number} classId - 班级ID
 * @param {number} studentId - 学生ID
 * @returns {Promise<Object>} 移除结果
 */
export function removeStudentFromClass(classId: number | string, studentId: number | string): Promise<unknown> {
  return request.delete(`/api/admin/classes/${classId}/students/${studentId}`)
}

/**
 * 分配班级教师
 * @param {number} classId - 班级ID
 * @param {number} teacherId - 教师ID
 * @returns {Promise<Object>} 分配结果
 */
export function assignClassTeacher(classId: number | string, teacherId: number | string): Promise<unknown> {
  return request.post(`/api/admin/classes/${classId}/assign-teacher`, {
    teacher_id: teacherId
  })
}

/**
 * 获取班级统计
 * @param {number} classId - 班级ID
 * @returns {Promise<Object>} 统计数据
 */
export function getClassStats(classId: number | string): Promise<unknown> {
  return request.get(`/api/admin/classes/${classId}/statistics`)
}
