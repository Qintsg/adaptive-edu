/**
 * 管理端系统日志 API。
 *
 * :Project: adaptive-edu
 * :File: log.ts
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import request from '../index'

export type LogLevelFilter = 'info' | 'error'

export interface AdminLogListParams {
  page?: number
  page_size?: number
  size?: number
  module?: string
  action_type?: string
  action?: string
  user_id?: number | string
  level?: LogLevelFilter | string
  keyword?: string
  start_date?: string
  end_date?: string
  start_time?: string
  end_time?: string
}

export interface AdminLogPayload {
  id?: number | string
  user?: number | string | null
  username?: string | null
  action_type?: string | null
  action_type_display?: string | null
  module?: string | null
  module_display?: string | null
  description?: string | null
  request_path?: string | null
  request_method?: string | null
  request_params?: unknown
  response_status?: number | string | null
  is_success?: boolean | number | string | null
  error_message?: string | null
  ip_address?: string | null
  user_agent?: string | null
  created_at?: string | null
}

export interface AdminLogListResponse {
  results?: AdminLogPayload[]
  count?: number
  num_pages?: number
  current_page?: number
  has_next?: boolean
  has_previous?: boolean
}

export interface AdminLogStatItem {
  action_type?: string
  module?: string
  date?: string
  count?: number
}

export interface AdminLogStatisticsResponse {
  by_action_type?: AdminLogStatItem[]
  by_module?: AdminLogStatItem[]
  daily?: AdminLogStatItem[]
}

export interface AdminLogOption {
  value: string
  label: string
}

export interface AdminLogOptionsResponse {
  action_types?: AdminLogOption[]
  modules?: AdminLogOption[]
}

export interface CleanExpiredLogsPayload {
  days: number
}

export interface CleanExpiredLogsResponse {
  deleted_count?: number
  kept_days?: number
}

/**
 * 获取操作日志列表。
 *
 * :param params: 查询参数。
 * :returns: 日志分页数据。
 */
export function getLogs(params: AdminLogListParams = {}): Promise<AdminLogListResponse> {
  return request.get<AdminLogListResponse>('/api/admin/logs', { params })
}

/**
 * 获取系统日志列表。
 *
 * :param params: 查询参数。
 * :returns: 日志分页数据。
 */
export function getSystemLogs(params: AdminLogListParams = {}): Promise<AdminLogListResponse> {
  return getLogs(params)
}

/**
 * 获取日志详情。
 *
 * :param logId: 日志 ID。
 * :returns: 日志详情。
 */
export function getLogDetail(logId: number | string): Promise<AdminLogPayload> {
  return request.get<AdminLogPayload>(`/api/admin/logs/${logId}`)
}

/**
 * 获取日志统计。
 *
 * :param params: 统计筛选参数。
 * :returns: 日志统计数据。
 */
export function getLogStatistics(params: AdminLogListParams = {}): Promise<AdminLogStatisticsResponse> {
  return request.get<AdminLogStatisticsResponse>('/api/admin/logs/statistics', { params })
}

/**
 * 获取日志筛选选项。
 *
 * :returns: 操作类型和模块选项。
 */
export function getLogOptions(): Promise<AdminLogOptionsResponse> {
  return request.get<AdminLogOptionsResponse>('/api/admin/logs/options')
}

/**
 * 获取日志模块列表。
 *
 * :returns: 模块选项。
 */
export function getLogModules(): Promise<AdminLogOption[]> {
  return request.get<AdminLogOption[]>('/api/admin/logs/modules')
}

/**
 * 获取日志操作类型列表。
 *
 * :returns: 操作类型选项。
 */
export function getLogActions(): Promise<AdminLogOption[]> {
  return request.get<AdminLogOption[]>('/api/admin/logs/actions')
}

/**
 * 导出日志。
 *
 * :param params: 导出筛选条件。
 * :returns: CSV 文件 Blob。
 */
export function exportLogs(params: AdminLogListParams = {}): Promise<Blob> {
  return request.get<Blob>('/api/admin/logs/export', {
    params,
    responseType: 'blob'
  })
}

/**
 * 导出数据。
 *
 * :param params: 导出筛选条件。
 * :returns: CSV 文件 Blob。
 */
export function exportData(params: AdminLogListParams = {}): Promise<Blob> {
  return exportLogs(params)
}

/**
 * 清理过期日志。
 *
 * :param data: 清理保留天数。
 * :returns: 清理结果。
 */
export function cleanExpiredLogs(data: CleanExpiredLogsPayload): Promise<CleanExpiredLogsResponse> {
  return request.delete<CleanExpiredLogsResponse>('/api/admin/logs/clean', { params: data })
}
