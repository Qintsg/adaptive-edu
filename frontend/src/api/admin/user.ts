/**
 * 管理端 - 用户管理 API。
 *
 * :Project: adaptive-edu
 * :File: user.ts
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import request from '../index'

export type AdminUserRole = 'student' | 'teacher' | 'admin'

export interface AdminUserListParams {
  page?: number
  size?: number
  role?: AdminUserRole
  query?: string
  status?: string
}

export interface AdminUserPayload {
  user_id?: number | string
  id?: number | string
  username?: string
  real_name?: string
  first_name?: string
  email?: string
  phone?: string
  phone_number?: string
  role?: string
  status?: string
  is_active?: boolean | number | string
  last_login?: string | null
  date_joined?: string | null
  created_at?: string | null
}

export interface AdminUserListResponse {
  users?: AdminUserPayload[]
  total?: number
}

export interface AdminUserMutationPayload {
  username: string
  role: AdminUserRole
  real_name?: string
  email?: string
  phone?: string
  password?: string
}

export interface AdminUserResetPasswordResponse {
  user_id?: number | string
  new_password?: string
}

export interface AdminUserBatchStatusResponse {
  updated_count?: number
  target_status?: 'active' | 'inactive' | string
}

/**
 * 获取用户列表。
 *
 * :param params: 查询参数。
 * :returns: 用户列表和分页信息。
 */
export function getUsers(params: AdminUserListParams): Promise<AdminUserListResponse> {
  return request.get<AdminUserListResponse>('/api/admin/users', { params })
}

/**
 * 获取用户列表（别名兼容旧代码）。
 *
 * :param params: 查询参数。
 * :returns: 用户列表和分页信息。
 */
export function getUserList(params: AdminUserListParams): Promise<AdminUserListResponse> {
  return request.get<AdminUserListResponse>('/api/admin/users', { params })
}

/**
 * 获取用户详情。
 *
 * :param userId: 用户 ID。
 * :returns: 用户详细信息。
 */
export function getUserDetail(userId: number | string): Promise<AdminUserPayload> {
  return request.get<AdminUserPayload>(`/api/admin/users/${userId}`)
}

/**
 * 创建用户。
 *
 * :param data: 用户信息。
 * :returns: 创建结果。
 */
export function createUser(data: AdminUserMutationPayload): Promise<unknown> {
  return request.post('/api/admin/users/create', data)
}

/**
 * 更新用户信息。
 *
 * :param userId: 用户 ID。
 * :param data: 更新的用户信息。
 * :returns: 更新结果。
 */
export function updateUser(userId: number | string, data: AdminUserMutationPayload): Promise<unknown> {
  return request.put(`/api/admin/users/${userId}/update`, data)
}

/**
 * 删除用户。
 *
 * :param userId: 用户 ID。
 * :returns: 删除结果。
 */
export function deleteUser(userId: number | string): Promise<unknown> {
  return request.delete(`/api/admin/users/${userId}/delete`)
}

/**
 * 批量删除用户。
 *
 * :param userIds: 用户 ID 列表。
 * :returns: 删除结果。
 */
export function batchDeleteUsers(userIds: Array<number | string>): Promise<unknown> {
  return request.post('/api/admin/users/batch-delete', { user_ids: userIds })
}

/**
 * 重置用户密码。
 *
 * :param userId: 用户 ID。
 * :param newPassword: 新密码，不提供则自动生成。
 * :returns: 重置结果。
 */
export function resetUserPassword(
  userId: number | string,
  newPassword?: string
): Promise<AdminUserResetPasswordResponse> {
  return request.post(`/api/admin/users/${userId}/reset-password`, {
    new_password: newPassword
  })
}

/**
 * 批量启停用户。
 *
 * :param userIds: 用户 ID 列表。
 * :param isActive: true 启用，false 停用。
 * :returns: 批量更新结果。
 */
export function batchUpdateUserStatus(
  userIds: Array<number | string>,
  isActive: boolean
): Promise<AdminUserBatchStatusResponse> {
  return request.post('/api/admin/users/batch-status', {
    user_ids: userIds,
    is_active: isActive
  })
}

/**
 * 禁用用户。
 *
 * :param userId: 用户 ID。
 * :returns: 操作结果。
 */
export function disableUser(userId: number | string): Promise<unknown> {
  return request.post(`/api/admin/users/${userId}/disable`)
}

/**
 * 启用用户。
 *
 * :param userId: 用户 ID。
 * :returns: 操作结果。
 */
export function enableUser(userId: number | string): Promise<unknown> {
  return request.post(`/api/admin/users/${userId}/enable`)
}

/**
 * 批量导入用户。
 *
 * :param file: 用户数据文件。
 * :returns: 导入结果。
 */
export function importUsers(file: File): Promise<unknown> {
  const formData = new FormData()
  formData.append('file', file)
  return request.post('/api/admin/users/import', formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  })
}

/**
 * 导出用户列表。
 *
 * :param params: 筛选参数。
 * :returns: 导出的文件。
 */
export function exportUsers(params: AdminUserListParams & { format?: string }): Promise<Blob> {
  return request.get('/api/admin/users/export', {
    params,
    responseType: 'blob'
  })
}

/**
 * 获取用户导入模板。
 *
 * :returns: 模板文件。
 */
export function getUserImportTemplate(): Promise<Blob> {
  return request.get('/api/admin/users/template', {
    responseType: 'blob'
  })
}
