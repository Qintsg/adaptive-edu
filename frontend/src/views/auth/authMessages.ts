/**
 * 认证流程用户可读错误文案。
 *
 * :Project: adaptive-edu
 * :File: authMessages.ts
 * :Author: Qintsg
 * :Date: 2026-06-13
 */
import { extractApiErrorMessage } from '@/api'

const AUTH_MESSAGE_RULES: Array<[RegExp, string]> = [
  [/账号或密码错误|credentials|invalid/i, '账号或密码不正确，请检查后再试。'],
  [/账号和密码不能为空/i, '请输入账号和密码后再登录。'],
  [/账户已禁用/i, '该账号已被停用，请联系管理员处理。'],
  [/用户名已存在|username.*already|user.*exists/i, '这个用户名已经被使用，请换一个用户名。'],
  [/该邮箱已被注册|email.*already/i, '这个邮箱已经绑定过账号，请更换邮箱或直接登录。'],
  [/该手机号已被注册|phone.*already/i, '这个手机号已经绑定过账号，请更换手机号或直接登录。'],
  [/教师或管理员注册需要提供激活码|教师注册需要激活码|activation.*required/i, '教师注册需要管理员提供的激活码。'],
  [/激活码不存在|activation.*not.*exist/i, '激活码不存在，请核对后重新输入。'],
  [/激活码无效或已过期|activation.*expired|activation.*invalid/i, '激活码已失效，请向管理员获取新的激活码。'],
  [/不能用于.*teacher注册|不能用于教师注册/i, '这个激活码不是教师激活码，请确认领取的激活码类型。'],
  [/不能用于.*admin注册|不能用于管理员注册/i, '这个激活码不是管理员激活码，请确认领取的激活码类型。'],
  [/password.*too common|密码.*常见/i, '密码过于常见，请换一个更难猜的密码。'],
  [/password.*numeric|密码.*数字/i, '密码不能全是数字，请加入字母或符号。'],
  [/password.*short|密码.*短/i, '密码长度不够，请至少输入 8 位。']
]

/**
 * 将后端认证错误映射为更可操作的中文提示。
 *
 * :param error: 接口错误对象。
 * :param fallback: 默认文案。
 * :returns: 面向用户的认证错误提示。
 */
export function getAuthErrorMessage(error: unknown, fallback: string): string {
  const rawMessage = extractApiErrorMessage(error, fallback)
  const matchedRule = AUTH_MESSAGE_RULES.find(([pattern]) => pattern.test(rawMessage))
  return matchedRule?.[1] ?? rawMessage
}
