/**
 * AI 输出透明化元信息模型。
 *
 * :Project: adaptive-edu
 * :File: aiMetaModels.ts
 * :Author: Qintsg
 * :Date: 2026-06-17
 */

export type AIMetaDegradeReason =
  | ''
  | 'no_llm_key'
  | 'llm_parse_error'
  | 'llm_call_error'
  | 'rag_miss'
  | 'kt_fallback'
  | 'http_fallback'
  | string

export interface AIMeta {
  degraded: boolean
  degradeReason: AIMetaDegradeReason
  sourceCount: number
  generatedAt: string
  label: string
}

export const AI_META_REASON_LABELS: Record<string, string> = {
  no_llm_key: '模板兜底',
  llm_parse_error: '解析兜底',
  llm_call_error: '调用兜底',
  rag_miss: '课程证据不足',
  kt_fallback: '统计估计',
  http_fallback: 'HTTP 保底'
}

export const AI_META_REASON_DESCRIPTIONS: Record<string, string> = {
  no_llm_key: '未配置 LLM Key，本次内容来自规则或模板兜底。',
  llm_parse_error: '模型输出不可解析，本次内容使用模板兜底。',
  llm_call_error: '模型调用失败，本次内容使用模板兜底。',
  rag_miss: '未命中足够课程证据或缺少课程图谱上下文，本次回答不能视为课程图谱结论。',
  kt_fallback: '掌握度来自统计估计，不是完整知识追踪模型输出。',
  http_fallback: '实时通道不可用，本次改用 HTTP 任务链路完成。'
}

/**
 * 收敛任意文本。
 *
 * :param value: 待收敛值。
 * :returns: 文本。
 */
export function normalizeAIMetaText(value: unknown): string {
  if (value === null || value === undefined) return ''
  return String(value).trim()
}

/**
 * 判断未知值是否为普通对象。
 *
 * :param value: 待判断值。
 * :returns: 普通对象时返回 true。
 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

/**
 * 将任意数字规整为非负整数。
 *
 * :param value: 原始值。
 * :returns: 非负整数。
 */
function normalizeNonNegativeInteger(value: unknown): number {
  const parsedValue = Number(value)
  return Number.isFinite(parsedValue) && parsedValue > 0 ? Math.floor(parsedValue) : 0
}

/**
 * 规整后端 ai_meta 载荷。
 *
 * :param value: 原始 ai_meta。
 * :returns: 规整后的元信息或 null。
 */
export function normalizeAIMeta(value: unknown): AIMeta | null {
  if (!isRecord(value)) return null

  const degradeReason = normalizeAIMetaText(value.degrade_reason ?? value.degradeReason)
  const degraded = Boolean(value.degraded || degradeReason)
  const label = normalizeAIMetaText(value.label) || AI_META_REASON_LABELS[degradeReason] || (degraded ? 'AI 输出已降级' : 'AI 输出')

  return {
    degraded,
    degradeReason,
    sourceCount: normalizeNonNegativeInteger(value.source_count ?? value.sourceCount),
    generatedAt: normalizeAIMetaText(value.generated_at ?? value.generatedAt),
    label
  }
}

/**
 * 获取 ai_meta 标签类型。
 *
 * :param meta: AI 元信息。
 * :returns: Naive UI 标签类型。
 */
export function getAIMetaTagType(meta: AIMeta | null): 'default' | 'info' | 'success' | 'warning' | 'error' {
  if (!meta) return 'default'
  if (!meta.degraded) return meta.sourceCount > 0 ? 'success' : 'info'
  if (meta.degradeReason === 'llm_call_error' || meta.degradeReason === 'llm_parse_error') return 'error'
  return 'warning'
}

/**
 * 生成人话说明。
 *
 * :param meta: AI 元信息。
 * :returns: 说明文本。
 */
export function describeAIMeta(meta: AIMeta | null): string {
  if (!meta) return ''
  const reasonDescription = AI_META_REASON_DESCRIPTIONS[meta.degradeReason]
  if (reasonDescription) return reasonDescription
  if (meta.degraded) return meta.label || '本次 AI 输出发生降级，请结合来源和上下文复核。'
  if (meta.sourceCount > 0) return `本次输出引用了 ${meta.sourceCount} 条课程证据。`
  return meta.label || '本次 AI 输出未声明降级。'
}

/**
 * 从业务载荷中读取 ai_meta。
 *
 * :param payload: 业务载荷。
 * :returns: 元信息或 null。
 */
export function extractAIMeta(payload: unknown): AIMeta | null {
  if (!isRecord(payload)) return null
  return normalizeAIMeta(payload.ai_meta ?? payload.aiMeta)
}
