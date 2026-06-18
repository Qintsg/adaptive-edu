/**
 * 教师端课程配置管理 API。
 *
 * :Project: adaptive-edu
 * :File: settings.ts
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import request from '../index'

export interface TeacherCourseSettingsPayload {
  exam_pass_score?: number
  exam_duration?: number
  allow_retake?: boolean
  max_retake_times?: number
  resource_approval?: boolean
  auto_publish_exam?: boolean
  show_answer_after_exam?: boolean
  allow_late_submission?: boolean
  initial_assessment_count?: number
  [key: string]: unknown
}

/**
 * 获取课程配置。
 *
 * :param courseId: 课程 ID。
 * :returns: 课程配置。
 */
export function getCourseSettings(courseId: number | string): Promise<TeacherCourseSettingsPayload> {
  return request.get<TeacherCourseSettingsPayload>(`/api/teacher/courses/${courseId}/settings`)
}

/**
 * 更新课程配置。
 *
 * :param courseId: 课程 ID。
 * :param data: 配置数据。
 * :returns: 更新结果。
 */
export function updateCourseSettings(
  courseId: number | string,
  data: TeacherCourseSettingsPayload
): Promise<unknown> {
  return request.put(`/api/teacher/courses/${courseId}/settings/update`, data)
}
