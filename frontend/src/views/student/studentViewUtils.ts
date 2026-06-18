/**
 * 学生端视图的轻量数据归一化工具。
 *
 * :Project: adaptive-edu
 * :File: studentViewUtils.ts
 * :Author: Qintsg
 * :Date: 2026-06-12
 */

export type Identifier = number | string

/**
 * 将未知值收敛为普通对象。
 *
 * :param value: 任意输入值。
 * :returns: 普通对象。
 */
export function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {}
}

/**
 * 收敛文本字段。
 *
 * :param value: 任意输入值。
 * :returns: 去首尾空格后的文本。
 */
export function normalizeText(value: unknown): string {
  if (value === null || value === undefined) return ''
  return String(value).trim()
}

/**
 * 收敛数值字段。
 *
 * :param value: 任意输入值。
 * :param fallback: 解析失败时的回退值。
 * :returns: 数值。
 */
export function normalizeNumber(value: unknown, fallback = 0): number {
  const parsedValue = Number(value)
  return Number.isFinite(parsedValue) ? parsedValue : fallback
}

/**
 * 收敛标识符字段。
 *
 * :param value: 任意输入值。
 * :param fallback: 空值时的回退标识。
 * :returns: 字符串或数值标识。
 */
export function normalizeIdentifier(value: unknown, fallback: Identifier | null = null): Identifier | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  const text = normalizeText(value)
  if (!text) return fallback
  const parsedValue = Number(text)
  return Number.isFinite(parsedValue) ? parsedValue : text
}

/**
 * 收敛布尔字段。
 *
 * :param value: 任意输入值。
 * :param fallback: 解析失败时的回退值。
 * :returns: 布尔值。
 */
export function normalizeBoolean(value: unknown, fallback = false): boolean {
  if (typeof value === 'boolean') return value
  if (typeof value === 'number') return value !== 0
  const text = normalizeText(value).toLowerCase()
  if (['true', '1', 'yes', 'published', 'completed', 'started', 'active'].includes(text)) return true
  if (['false', '0', 'no', 'draft', 'pending'].includes(text)) return false
  return fallback
}

/**
 * 从响应中提取数组字段。
 *
 * :param value: 后端响应。
 * :param keys: 可能的列表字段名。
 * :returns: 数组。
 */
export function extractList(value: unknown, keys: string[]): unknown[] {
  if (Array.isArray(value)) return value
  const payload = asRecord(value)
  for (const key of keys) {
    const listValue = payload[key]
    if (Array.isArray(listValue)) return listValue
  }
  if (Array.isArray(payload.results)) return payload.results
  return []
}

/**
 * 格式化日期文本。
 *
 * :param value: 日期文本或时间戳。
 * :returns: 本地日期文本。
 */
export function formatDate(value: unknown): string {
  const text = normalizeText(value)
  if (!text) return '-'
  const parsedDate = new Date(text)
  return Number.isNaN(parsedDate.getTime()) ? '-' : parsedDate.toLocaleDateString('zh-CN')
}

/**
 * 解析时间戳。
 *
 * :param value: 日期文本或时间戳。
 * :param fallback: 解析失败的回退值。
 * :returns: 毫秒时间戳。
 */
export function parseTimestamp(value: unknown, fallback = 0): number {
  const text = normalizeText(value)
  if (!text) return fallback
  const parsedValue = Date.parse(text)
  return Number.isNaN(parsedValue) ? fallback : parsedValue
}
