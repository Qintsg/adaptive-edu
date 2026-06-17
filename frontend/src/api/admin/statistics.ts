/**
 * 管理端统计数据 API。
 *
 * :Project: adaptive-edu
 * :File: statistics.ts
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import request from '../index'

export interface AdminRoleDistribution {
  student?: number
  teacher?: number
  admin?: number
}

export interface AdminOverviewStatsResponse {
  userCount?: number
  courseCount?: number
  classCount?: number
  studentCount?: number
  teacherCount?: number
  onlineRate?: string
  roleDistribution?: AdminRoleDistribution
  user_count?: number
  course_count?: number
  class_count?: number
  student_count?: number
  teacher_count?: number
  online_rate?: string
  role_distribution?: AdminRoleDistribution
}

export interface AdminStatisticQueryParams {
  start_date?: string
  end_date?: string
  granularity?: 'day' | 'week' | 'month' | string
  course_id?: number | string
  limit?: number
  days?: number
  type?: string
  format?: string
}

export interface AdminUserStatsResponse {
  total_users?: number
  daily_registrations?: Array<Record<string, unknown>>
  role_distribution?: Array<Record<string, unknown>>
}

export interface AdminCourseStatsResponse {
  total_courses?: number
  total_classes?: number
  total_enrollments?: number
  top_courses?: Array<Record<string, unknown>>
}

export interface AdminLearningStatsResponse {
  total_learning_records?: number
  total_answers?: number
  correct_answers?: number
  accuracy?: number
}

export interface AdminExamStatsResponse {
  total_exams?: number
  total_submissions?: number
  average_score?: number
}

export interface AdminActiveUserRankingResponse {
  active_users?: Array<Record<string, unknown>>
  days?: number
}

export interface AdminSystemReportResponse {
  users?: Record<string, number>
  courses?: Record<string, number>
  exams?: Record<string, number>
  answers?: Record<string, number>
  logs?: Record<string, number>
}

export type SystemHealthStatus = 'ok' | 'degraded' | 'disabled' | 'error' | string

export interface SystemHealthCheck {
  status?: SystemHealthStatus
  message?: string
  available?: boolean
  configured?: boolean
  [key: string]: unknown
}

export interface SystemHealthChecks {
  db?: SystemHealthCheck
  neo4j?: SystemHealthCheck
  rag?: SystemHealthCheck
  kt?: SystemHealthCheck
  llm?: SystemHealthCheck
}

export interface AdminSystemHealthResponse {
  status?: SystemHealthStatus
  checks?: SystemHealthChecks
}

/**
 * 获取系统概览统计。
 *
 * :returns: 概览统计数据。
 */
export function getOverviewStats(): Promise<AdminOverviewStatsResponse> {
  return request.get<AdminOverviewStatsResponse>('/api/admin/statistics/overview')
}

/**
 * 获取系统统计数据。
 *
 * :returns: 概览统计数据。
 */
export function getSystemStats(): Promise<AdminOverviewStatsResponse> {
  return getOverviewStats()
}

/**
 * 获取用户统计。
 *
 * :param params: 查询参数。
 * :returns: 用户统计数据。
 */
export function getUserStats(params: AdminStatisticQueryParams = {}): Promise<AdminUserStatsResponse> {
  return request.get<AdminUserStatsResponse>('/api/admin/statistics/users', { params })
}

/**
 * 获取课程统计。
 *
 * :param params: 查询参数。
 * :returns: 课程统计数据。
 */
export function getCourseStats(params: AdminStatisticQueryParams = {}): Promise<AdminCourseStatsResponse> {
  return request.get<AdminCourseStatsResponse>('/api/admin/statistics/courses', { params })
}

/**
 * 获取学习统计。
 *
 * :param params: 查询参数。
 * :returns: 学习统计数据。
 */
export function getLearningStats(params: AdminStatisticQueryParams = {}): Promise<AdminLearningStatsResponse> {
  return request.get<AdminLearningStatsResponse>('/api/admin/statistics/learning', { params })
}

/**
 * 获取考试统计。
 *
 * :param params: 查询参数。
 * :returns: 考试统计数据。
 */
export function getExamStats(params: AdminStatisticQueryParams = {}): Promise<AdminExamStatsResponse> {
  return request.get<AdminExamStatsResponse>('/api/admin/statistics/exams', { params })
}

/**
 * 获取活跃用户排行。
 *
 * :param params: 查询参数。
 * :returns: 活跃用户排行。
 */
export function getActiveUserRanking(
  params: AdminStatisticQueryParams = {}
): Promise<AdminActiveUserRankingResponse> {
  return request.get<AdminActiveUserRankingResponse>('/api/admin/statistics/active-users', { params })
}

/**
 * 获取系统运行报告。
 *
 * :param params: 查询参数。
 * :returns: 系统报告。
 */
export function getSystemReport(params: AdminStatisticQueryParams = {}): Promise<AdminSystemReportResponse> {
  return request.get<AdminSystemReportResponse>('/api/admin/statistics/report', { params })
}

/**
 * 获取系统健康聚合状态。
 *
 * :returns: PostgreSQL、Neo4j、RAG、KT、LLM 健康状态。
 */
export function getAdminSystemHealth(): Promise<AdminSystemHealthResponse> {
  return request.get<AdminSystemHealthResponse>('/api/admin/system/health')
}

/**
 * 导出统计数据。
 *
 * :param params: 导出参数。
 * :returns: 导出文件。
 */
export function exportStatistics(params: AdminStatisticQueryParams): Promise<Blob> {
  return request.get<Blob>('/api/admin/statistics/export', {
    params,
    responseType: 'blob'
  })
}
