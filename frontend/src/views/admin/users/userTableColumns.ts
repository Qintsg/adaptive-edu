/**
 * 用户管理表格列定义。
 *
 * :Project: adaptive-edu
 * :File: userTableColumns.ts
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import { h } from 'vue'
import {
  NButton,
  NDropdown,
  NSpace,
  NTag,
  type DropdownOption,
  type DataTableColumns
} from 'naive-ui'

import type {
  AdminUserRecord,
  AdminUserStatus,
  UserTableActions
} from './types'
import type { AdminUserRole } from '@/api/admin/user'

const roleTypeMap = {
  admin: 'error',
  teacher: 'warning',
  student: 'info'
} as const satisfies Record<AdminUserRole, 'error' | 'warning' | 'info'>

const roleTextMap = {
  admin: '管理员',
  teacher: '教师',
  student: '学生'
} as const satisfies Record<AdminUserRole, string>

const statusTypeMap = {
  active: 'success',
  disabled: 'error'
} as const satisfies Record<AdminUserStatus, 'success' | 'error'>

/**
 * 获取角色标签类型。
 *
 * :param roleCode: 用户角色。
 * :returns: Naive Tag 类型。
 */
export function getRoleType(roleCode: AdminUserRole): 'error' | 'warning' | 'info' {
  return roleTypeMap[roleCode]
}

/**
 * 获取角色中文名。
 *
 * :param roleCode: 用户角色。
 * :returns: 中文角色名。
 */
export function getRoleText(roleCode: AdminUserRole): string {
  return roleTextMap[roleCode]
}

/**
 * 创建用户表格列定义。
 *
 * :param actions: 行操作回调。
 * :returns: Naive DataTable columns。
 */
export function createUserTableColumns(actions: UserTableActions): DataTableColumns<AdminUserRecord> {
  return [
    { title: '用户名', key: 'username', width: 140 },
    {
      title: '姓名',
      key: 'realNameText',
      width: 120,
      render: row => row.realNameText || '-'
    },
    { title: '邮箱', key: 'emailText', minWidth: 180 },
    {
      title: '手机号',
      key: 'phoneText',
      width: 140,
      render: row => row.phoneText || '-'
    },
    {
      title: '角色',
      key: 'roleCode',
      width: 110,
      render(row) {
        return h(NTag, { type: getRoleType(row.roleCode) }, { default: () => getRoleText(row.roleCode) })
      }
    },
    {
      title: '状态',
      key: 'statusText',
      width: 90,
      render(row) {
        return h(
          NTag,
          { type: statusTypeMap[row.statusText], size: 'small' },
          { default: () => (row.statusText === 'active' ? '正常' : '禁用') }
        )
      }
    },
    { title: '最后登录', key: 'lastLoginText', width: 170 },
    { title: '注册时间', key: 'createdAtText', width: 130 },
    {
      title: '操作',
      key: 'actions',
      width: 210,
      fixed: 'right',
      render(row) {
        const moreOptions: DropdownOption[] = [
          {
            label: '重置密码',
            key: 'resetPassword'
          },
          {
            label: row.statusText === 'active' ? '禁用' : '启用',
            key: 'toggle'
          },
          {
            label: '删除',
            key: 'delete'
          }
        ]
        return h(NSpace, { size: 6, wrap: false }, {
          default: () => [
            h(NButton, {
              size: 'small',
              text: true,
              type: 'primary',
              onClick: () => actions.edit(row)
            }, { default: () => '编辑' }),
            h(
              NDropdown,
              {
                trigger: 'click',
                options: moreOptions,
                onSelect: (key: string) => {
                  if (key === 'resetPassword') actions.resetPassword(row)
                  if (key === 'toggle') actions.toggleStatus(row)
                  if (key === 'delete') actions.delete(row)
                }
              },
              {
                default: () => h(NButton, { size: 'small', text: true }, { default: () => '更多' })
              }
            )
          ]
        })
      }
    }
  ]
}
