/**
 * 认证错误文案单元测试。
 *
 * :Project: adaptive-edu
 * :File: authMessages.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-13
 */
import { ApiClientError } from '@/api'

import { getAuthErrorMessage } from '../authMessages'

describe('views/auth/authMessages', () => {
  it('maps invalid credentials to actionable copy', () => {
    expect(getAuthErrorMessage(new ApiClientError('账号或密码错误'), '登录失败')).toBe('账号或密码不正确，请检查后再试。')
  })

  it('maps activation code failures to teacher guidance', () => {
    expect(getAuthErrorMessage(new ApiClientError('激活码无效或已过期'), '注册失败')).toBe('激活码已失效，请向管理员获取新的激活码。')
    expect(getAuthErrorMessage(new ApiClientError('教师或管理员注册需要提供激活码'), '注册失败')).toBe('教师注册需要管理员提供的激活码。')
    expect(getAuthErrorMessage(new ApiClientError('此激活码不能用于teacher注册'), '注册失败')).toBe('这个激活码不是教师激活码，请确认领取的激活码类型。')
  })

  it('keeps unknown backend messages', () => {
    expect(getAuthErrorMessage(new ApiClientError('服务暂时不可用'), '注册失败')).toBe('服务暂时不可用')
  })
})
