/**
 * 用户管理数据模型归一化。
 *
 * :Project: adaptive-edu
 * :File: userModels.ts
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import type {
  AdminUserListParams,
  AdminUserPayload,
  AdminUserRole
} from '@/api/admin/user'
import type {
  AdminUserFilter,
  AdminUserForm,
  AdminUserRecord,
  AdminUserStatus
} from './types'

/**
 * 构造默认用户表单。
 *
 * :returns: 用户表单默认值。
 */
export function buildDefaultUserForm(): AdminUserForm {
  return {
    username: '',
    realName: '',
    email: '',
    phone: '',
    password: '',
    roleCode: 'student'
  }
}

/**
 * 收敛文本值。
 *
 * :param rawValue: 任意原始值。
 * :returns: 字符串。
 */
export function normalizeText(rawValue: unknown): string {
  if (typeof rawValue === 'string') return rawValue
  if (typeof rawValue === 'number') return String(rawValue)
  return ''
}

/**
 * 收敛标识符。
 *
 * :param rawValue: 任意原始值。
 * :returns: 去空格标识符。
 */
export function normalizeIdentifier(rawValue: unknown): string {
  return normalizeText(rawValue).trim()
}

/**
 * 收敛布尔值。
 *
 * :param rawValue: 任意原始值。
 * :param fallbackValue: 默认值。
 * :returns: 布尔值。
 */
export function normalizeBoolean(rawValue: unknown, fallbackValue = false): boolean {
  if (typeof rawValue === 'boolean') return rawValue
  if (typeof rawValue === 'number') return rawValue !== 0
  if (typeof rawValue === 'string') {
    const loweredValue = rawValue.trim().toLowerCase()
    if (['true', '1', 'yes', 'active'].includes(loweredValue)) return true
    if (['false', '0', 'no', 'inactive', 'disabled'].includes(loweredValue)) return false
  }
  return fallbackValue
}

/**
 * 格式化日期展示。
 *
 * :param rawDateText: 日期文本。
 * :returns: 本地化日期。
 */
export function formatDate(rawDateText: unknown): string {
  const dateText = normalizeText(rawDateText)
  if (!dateText) return ''
  const parsedDate = new Date(dateText)
  return Number.isNaN(parsedDate.getTime()) ? dateText : parsedDate.toLocaleDateString('zh-CN')
}

/**
 * 统一收敛用户状态。
 *
 * :param rawStatus: 后端状态文本。
 * :param rawIsActive: 后端激活字段。
 * :returns: 页面状态。
 */
export function normalizeUserStatus(rawStatus: unknown, rawIsActive: unknown): AdminUserStatus {
  const statusText = normalizeText(rawStatus).trim().toLowerCase()
  if (statusText === 'active') return 'active'
  if (['inactive', 'disabled'].includes(statusText)) return 'disabled'
  return normalizeBoolean(rawIsActive, true) ? 'active' : 'disabled'
}

/**
 * 收敛用户角色。
 *
 * :param rawRole: 后端角色字段。
 * :returns: 页面支持的角色。
 */
export function normalizeUserRole(rawRole: unknown): AdminUserRole {
  const role = normalizeText(rawRole)
  return role === 'admin' || role === 'teacher' || role === 'student' ? role : 'student'
}

/**
 * 收敛用户列表项。
 *
 * :param payload: 用户接口原始项。
 * :returns: 表格行。
 */
export function normalizeUserRecord(payload: AdminUserPayload): AdminUserRecord {
  return {
    userId: normalizeIdentifier(payload.user_id ?? payload.id),
    username: normalizeText(payload.username),
    realNameText: normalizeText(payload.real_name ?? payload.first_name),
    emailText: normalizeText(payload.email),
    phoneText: normalizeText(payload.phone ?? payload.phone_number),
    roleCode: normalizeUserRole(payload.role),
    statusText: normalizeUserStatus(payload.status, payload.is_active),
    lastLoginText: formatDate(payload.last_login),
    createdAtText: formatDate(payload.date_joined ?? payload.created_at)
  }
}

/**
 * 构建用户列表查询参数。
 *
 * :param query: 当前分页查询。
 * :param filters: 用户筛选条件。
 * :returns: 后端查询参数。
 */
export function buildUserParams(
  query: { page: number; pageSize: number },
  filters: AdminUserFilter
): AdminUserListParams {
  const params: AdminUserListParams = {
    page: query.page,
    size: query.pageSize
  }
  if (filters.roleCode) params.role = filters.roleCode
  if (filters.keywordText.trim()) params.query = filters.keywordText.trim()
  return params
}
