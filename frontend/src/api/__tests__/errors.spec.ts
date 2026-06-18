/**
 * API 错误规范化单元测试。
 *
 * :Project: adaptive-edu
 * :File: errors.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import axios from 'axios'

import {
  ApiClientError,
  createApiError,
  extractApiErrorMessage,
  extractPayloadMessage,
  isApiErrorHandled,
  normalizeError
} from '../errors'

describe('api/errors', () => {
  it('prefers envelope msg over fallback', () => {
    expect(extractPayloadMessage({ msg: '课程不存在' }, '请求失败')).toBe('课程不存在')
  })

  it('uses detail when msg is absent', () => {
    expect(extractPayloadMessage({ detail: '权限不足' }, '请求失败')).toBe('权限不足')
  })

  it('flattens nested validation detail messages', () => {
    const payload = { data: { username: ['不能为空'], profile: { phone: '格式错误' } } }
    expect(extractPayloadMessage(payload, '请求失败')).toBe('username: 不能为空')
  })

  it('creates handled api client errors', () => {
    const error = createApiError('登录失效', { status: 401, code: 1001, handled: true })
    expect(error).toBeInstanceOf(ApiClientError)
    expect(error.status).toBe(401)
    expect(error.code).toBe(1001)
    expect(isApiErrorHandled(error)).toBe(true)
  })

  it('extracts message from axios response payload', () => {
    const error = new axios.AxiosError('Network Error')
    error.response = {
      data: { msg: '服务器开小差了' },
      status: 500,
      statusText: 'Server Error',
      headers: {},
      config: {} as never
    }
    expect(extractApiErrorMessage(error)).toBe('服务器开小差了')
  })

  it('normalizes unknown errors to a generic Error', () => {
    expect(normalizeError('boom').message).toBe('未知错误')
  })
})
