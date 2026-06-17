/**
 * 管理端日志视图模型测试。
 *
 * :Project: adaptive-edu
 * :File: logViewModels.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-17
 */
import {
  buildLogCopyPayload,
  buildLogParams,
  normalizeOperationLog,
  type LogFilter
} from '../logViewModels'

function buildFilter(overrides: Partial<LogFilter> = {}): LogFilter {
  return {
    level: null,
    module: null,
    actionType: null,
    userId: '',
    quickRange: 'all',
    dateRange: null,
    keyword: '',
    ...overrides
  }
}

describe('views/admin/logs/logViewModels', () => {
  it('builds combined params for module action user and today range', () => {
    const params = buildLogParams(
      { page: 2, pageSize: 50 },
      buildFilter({
        level: 'error',
        module: 'users',
        actionType: 'delete',
        userId: ' 42 ',
        quickRange: 'today',
        keyword: '失败'
      }),
      new Date('2026-06-17T15:30:00+08:00')
    )

    expect(params).toEqual({
      page: 2,
      page_size: 50,
      level: 'error',
      module: 'users',
      action_type: 'delete',
      user_id: '42',
      keyword: '失败',
      start_date: '2026-06-17',
      end_date: '2026-06-17'
    })
  })

  it('builds seven day quick range ending at current date', () => {
    const params = buildLogParams(
      { page: 1, pageSize: 20 },
      buildFilter({ quickRange: '7d' }),
      new Date('2026-06-17T09:00:00+08:00')
    )

    expect(params.start_date).toBe('2026-06-11')
    expect(params.end_date).toBe('2026-06-17')
  })

  it('normalizes warning and error severities from backend payload', () => {
    expect(normalizeOperationLog({
      id: 1,
      is_success: true,
      response_status: 404,
      username: 'admin',
      module: 'logs',
      action_type: 'read'
    }, 0).severity).toBe('warning')
    expect(normalizeOperationLog({
      id: 2,
      is_success: false,
      response_status: 500,
      username: 'admin',
      module: 'logs',
      action_type: 'read'
    }, 0).severity).toBe('error')
  })

  it('builds copyable error context without losing request params', () => {
    const payload = buildLogCopyPayload({
      id: 9,
      username: 'admin',
      module: 'users',
      action_type: 'delete',
      request_method: 'POST',
      request_path: '/api/admin/users/batch-delete',
      request_params: { user_ids: [1, 2] },
      response_status: 500,
      is_success: false,
      error_message: '数据库错误'
    })

    expect(JSON.parse(payload)).toEqual(expect.objectContaining({
      id: 9,
      username: 'admin',
      error_message: '数据库错误',
      request: {
        method: 'POST',
        path: '/api/admin/users/batch-delete',
        params: { user_ids: [1, 2] }
      }
    }))
  })
})
