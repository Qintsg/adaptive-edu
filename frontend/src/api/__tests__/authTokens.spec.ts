/**
 * 认证 token 存储单元测试。
 *
 * :Project: adaptive-edu
 * :File: authTokens.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import {
  clearStoredAuthTokens,
  getAuthStorage,
  getStoredAccessToken,
  getStoredRefreshToken
} from '../authTokens'

describe('api/authTokens', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
  })

  it('prefers local storage when access token exists there', () => {
    localStorage.setItem('access_token', 'local-access')
    sessionStorage.setItem('access_token', 'session-access')
    expect(getAuthStorage()).toBe(localStorage)
    expect(getStoredAccessToken()).toBe('local-access')
  })

  it('uses session storage when only session token exists', () => {
    sessionStorage.setItem('token', 'session-token')
    expect(getAuthStorage()).toBe(sessionStorage)
    expect(getStoredAccessToken()).toBe('session-token')
  })

  it('falls back to local storage when no token exists', () => {
    expect(getAuthStorage()).toBe(localStorage)
    expect(getStoredAccessToken()).toBeNull()
  })

  it('reads refresh token from local or session storage', () => {
    sessionStorage.setItem('refresh_token', 'session-refresh')
    expect(getStoredRefreshToken()).toBe('session-refresh')
    localStorage.setItem('refresh_token', 'local-refresh')
    expect(getStoredRefreshToken()).toBe('local-refresh')
  })

  it('clears all persisted auth and course keys', () => {
    localStorage.setItem('access_token', 'a')
    localStorage.setItem('current_course', 'c')
    sessionStorage.setItem('refresh_token', 'r')
    clearStoredAuthTokens()
    expect(localStorage.getItem('access_token')).toBeNull()
    expect(localStorage.getItem('current_course')).toBeNull()
    expect(sessionStorage.getItem('refresh_token')).toBeNull()
  })
})
