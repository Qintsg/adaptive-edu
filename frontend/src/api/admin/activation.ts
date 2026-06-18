/**
 * 管理端 - 激活码管理 API。
 *
 * :Project: adaptive-edu
 * :File: activation.ts
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import request from '../index'

export type ActivationCodeRole = 'teacher' | 'admin'

export interface ActivationCodeListParams {
  page?: number
  page_size?: number
  code_type?: ActivationCodeRole
  is_used?: boolean
  expired?: boolean
}

export interface ActivationCodePayload {
  code_id?: number | string
  id?: number | string
  code?: string
  code_type?: ActivationCodeRole
  role?: ActivationCodeRole
  is_used?: boolean
  used?: boolean
  used_at?: string | null
  used_by_username?: string | null
  used_by?: string | null
  expires_at?: string | null
}

export interface ActivationCodeListResponse {
  codes?: ActivationCodePayload[]
  total?: number
}

export interface GenerateActivationCodesPayload {
  code_type: ActivationCodeRole
  count: number
  expires_days?: number
  remark?: string
}

export interface GenerateActivationCodesResponse {
  codes?: ActivationCodePayload[]
}

/**
 * 获取激活码列表。
 *
 * :param params: 查询参数。
 * :returns: 激活码分页列表。
 */
export function getActivationCodes(params: ActivationCodeListParams): Promise<ActivationCodeListResponse> {
  return request.get<ActivationCodeListResponse>('/api/admin/activation-codes', { params })
}

/**
 * 获取激活码详情。
 *
 * :param codeId: 激活码 ID。
 * :returns: 激活码详情。
 */
export function getActivationCodeDetail(codeId: number | string): Promise<ActivationCodePayload> {
  return request.get<ActivationCodePayload>(`/api/admin/activation-codes/${codeId}`)
}

/**
 * 生成激活码。
 *
 * :param data: 生成参数。
 * :returns: 生成结果。
 */
export function generateActivationCodes(data: GenerateActivationCodesPayload): Promise<GenerateActivationCodesResponse> {
  return request.post('/api/admin/activation-codes/generate', data)
}

/**
 * 删除激活码。
 *
 * :param codeId: 激活码 ID。
 * :returns: 删除结果。
 */
export function deleteActivationCode(codeId: number | string): Promise<unknown> {
  return request.delete(`/api/admin/activation-codes/${codeId}`)
}

/**
 * 批量删除激活码。
 *
 * :param codeIds: 激活码 ID 列表。
 * :returns: 删除结果。
 */
export function batchDeleteActivationCodes(codeIds: Array<number | string>): Promise<unknown> {
  return request.post('/api/admin/activation-codes/batch-delete', {
    code_ids: codeIds
  })
}

/**
 * 验证激活码。
 *
 * :param code: 激活码。
 * :returns: 验证结果。
 */
export function validateActivationCode(code: string): Promise<unknown> {
  return request.post('/api/admin/activation-codes/validate', { code })
}

/**
 * 导出激活码。
 *
 * :param params: 筛选参数。
 * :returns: 导出的文件。
 */
export function exportActivationCodes(params: ActivationCodeListParams): Promise<Blob> {
  return request.get('/api/admin/activation-codes/export', {
    params,
    responseType: 'blob'
  })
}
