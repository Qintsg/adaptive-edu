/**
 * 用户管理页局部类型。
 *
 * :Project: adaptive-edu
 * :File: types.ts
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import type { AdminUserRole } from '@/api/admin/user'

export type AdminUserStatus = 'active' | 'disabled'

export interface AdminUserFilter extends Record<string, unknown> {
  roleCode: AdminUserRole | null
  keywordText: string
}

export interface AdminUserRecord {
  userId: string
  username: string
  realNameText: string
  emailText: string
  phoneText: string
  roleCode: AdminUserRole
  statusText: AdminUserStatus
  lastLoginText: string
  createdAtText: string
}

export interface AdminUserForm {
  username: string
  realName: string
  email: string
  phone: string
  password: string
  roleCode: AdminUserRole
}

export interface UserTableActions {
  edit: (record: AdminUserRecord) => void
  resetPassword: (record: AdminUserRecord) => void
  toggleStatus: (record: AdminUserRecord) => void
  delete: (record: AdminUserRecord) => void
}
