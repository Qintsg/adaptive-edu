/**
 * 管理端日志视图模型。
 *
 * :Project: adaptive-edu
 * :File: logViewModels.ts
 * :Author: Qintsg
 * :Date: 2026-06-17
 */
import type { AdminLogListParams, AdminLogPayload, LogLevelFilter } from '@/api/admin/log'

export type DateRangeValue = [number, number] | null
export type LogQuickRange = 'all' | 'today' | '7d' | 'custom'
export type LogSeverity = 'info' | 'warning' | 'error'

export interface LogFilter extends Record<string, unknown> {
  level: LogLevelFilter | null
  module: string | null
  actionType: string | null
  userId: string
  quickRange: LogQuickRange
  dateRange: DateRangeValue
  keyword: string
}

export interface OperationLogRow {
  logId: number | string
  createdAt: string
  severity: LogSeverity
  isSuccess: boolean
  usernameText: string
  moduleDisplayText: string
  actionTypeDisplayText: string
  descriptionText: string
  errorMessageText: string
  requestPathText: string
  requestMethodText: string
  responseStatusText: string
  ipAddressText: string
  payload: AdminLogPayload
}

/**
 * 收敛文本字段。
 *
 * :param value: 任意输入值。
 * :returns: 去首尾空格后的文本。
 */
export function normalizeText(value: unknown): string {
  if (value === null || value === undefined) return ''
  return String(value).trim()
}

/**
 * 收敛布尔字段。
 *
 * :param value: 任意输入值。
 * :param fallback: 回退布尔值。
 * :returns: 布尔值。
 */
export function normalizeBoolean(value: unknown, fallback = false): boolean {
  if (typeof value === 'boolean') return value
  if (typeof value === 'number') return value !== 0
  if (typeof value === 'string') {
    if (value === 'true' || value === '1') return true
    if (value === 'false' || value === '0') return false
  }
  return fallback
}

/**
 * 格式化日期时间。
 *
 * :param time: 后端时间文本。
 * :returns: 本地化日期时间。
 */
export function formatDisplayTime(time: unknown): string {
  const timeText = normalizeText(time)
  if (!timeText) return '-'
  const parsedDate = new Date(timeText)
  return Number.isNaN(parsedDate.getTime()) ? '-' : parsedDate.toLocaleString('zh-CN')
}

/**
 * 将时间戳格式化为查询日期。
 *
 * :param timestamp: 日期时间戳。
 * :returns: YYYY-MM-DD 日期文本。
 */
export function formatDateParam(timestamp: number): string {
  const date = new Date(timestamp)
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/**
 * 计算快捷时间范围。
 *
 * :param filters: 当前筛选条件。
 * :param now: 当前时间，测试可注入固定值。
 * :returns: 日期范围或空值。
 */
export function resolveLogDateRange(filters: LogFilter, now: Date = new Date()): DateRangeValue {
  if (filters.quickRange === 'today') {
    const start = new Date(now)
    start.setHours(0, 0, 0, 0)
    return [start.getTime(), start.getTime()]
  }

  if (filters.quickRange === '7d') {
    const end = new Date(now)
    end.setHours(0, 0, 0, 0)
    const start = new Date(end)
    start.setDate(start.getDate() - 6)
    return [start.getTime(), end.getTime()]
  }

  return filters.dateRange
}

/**
 * 归一化日志级别。
 *
 * :param isSuccess: 是否成功。
 * :param responseStatus: 响应状态码。
 * :returns: 展示级别。
 */
export function resolveLogSeverity(isSuccess: boolean, responseStatus: unknown): LogSeverity {
  if (!isSuccess) return 'error'
  const statusCode = Number(responseStatus)
  if (Number.isFinite(statusCode) && statusCode >= 400) return 'warning'
  return 'info'
}

/**
 * 收敛日志列表项。
 *
 * :param rawLog: 后端日志 payload。
 * :param index: 回退序号。
 * :returns: 页面日志行。
 */
export function normalizeOperationLog(rawLog: AdminLogPayload, index: number): OperationLogRow {
  const moduleText = normalizeText(rawLog.module)
  const actionTypeText = normalizeText(rawLog.action_type)
  const descriptionText = normalizeText(rawLog.description)
  const errorMessageText = normalizeText(rawLog.error_message)
  const isSuccess = normalizeBoolean(rawLog.is_success, true)

  return {
    logId: rawLog.id ?? index,
    createdAt: formatDisplayTime(rawLog.created_at),
    severity: resolveLogSeverity(isSuccess, rawLog.response_status),
    isSuccess,
    usernameText: normalizeText(rawLog.username) || '匿名',
    moduleDisplayText: normalizeText(rawLog.module_display) || moduleText || '-',
    actionTypeDisplayText: normalizeText(rawLog.action_type_display) || actionTypeText || '-',
    descriptionText: descriptionText || '-',
    errorMessageText,
    requestPathText: normalizeText(rawLog.request_path) || '-',
    requestMethodText: normalizeText(rawLog.request_method) || '-',
    responseStatusText: normalizeText(rawLog.response_status) || '-',
    ipAddressText: normalizeText(rawLog.ip_address) || '-',
    payload: rawLog
  }
}

/**
 * 构建日志查询参数。
 *
 * :param query: 表格分页查询。
 * :param filters: 当前筛选条件。
 * :param now: 当前时间，测试可注入固定值。
 * :returns: 后端日志查询参数。
 */
export function buildLogParams(
  query: { page: number; pageSize: number },
  filters: LogFilter,
  now: Date = new Date()
): AdminLogListParams {
  const params: AdminLogListParams = {
    page: query.page,
    page_size: query.pageSize
  }
  if (filters.level) params.level = filters.level
  if (filters.module) params.module = filters.module
  if (filters.actionType) params.action_type = filters.actionType
  if (filters.userId.trim()) params.user_id = filters.userId.trim()
  if (filters.keyword.trim()) params.keyword = filters.keyword.trim()

  const dateRange = resolveLogDateRange(filters, now)
  if (dateRange) {
    const [startDate, endDate] = dateRange
    params.start_date = formatDateParam(startDate)
    params.end_date = formatDateParam(endDate)
  }

  return params
}

/**
 * 构建用于报障复制的日志上下文。
 *
 * :param log: 日志详情。
 * :returns: 格式化 JSON 文本。
 */
export function buildLogCopyPayload(log: AdminLogPayload): string {
  return JSON.stringify({
    id: log.id,
    created_at: log.created_at,
    username: log.username,
    module: log.module,
    action_type: log.action_type,
    description: log.description,
    request: {
      method: log.request_method,
      path: log.request_path,
      params: log.request_params
    },
    response_status: log.response_status,
    is_success: log.is_success,
    error_message: log.error_message,
    ip_address: log.ip_address,
    user_agent: log.user_agent
  }, null, 2)
}
