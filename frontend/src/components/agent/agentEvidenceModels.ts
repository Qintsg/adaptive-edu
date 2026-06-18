/**
 * Agent 资源证据模型与跳转规则。
 *
 * :Project: adaptive-edu
 * :File: agentEvidenceModels.ts
 * :Author: Qintsg
 * :Date: 2026-06-14
 */

export interface AgentEvidenceItem {
  sourceType: string
  id: number | null
  title: string
  summary: string
  resourceType: string
}

/**
 * 收敛任意文本。
 *
 * :param value: 待规整值。
 * :returns: 文本。
 */
function normalizeText(value: unknown): string {
  if (value === null || value === undefined) return ''
  return String(value).trim()
}

/**
 * 规整正整数。
 *
 * :param value: 待规整值。
 * :returns: 正整数或 null。
 */
function normalizePositiveInt(value: unknown): number | null {
  const parsedValue = Number(value)
  return Number.isInteger(parsedValue) && parsedValue > 0 ? parsedValue : null
}

/**
 * 规整证据来源类型。
 *
 * :param value: 原始来源类型。
 * :returns: 标准来源类型。
 */
export function normalizeAgentEvidenceSourceType(value: unknown): string {
  const sourceType = normalizeText(value)
  if (sourceType === 'resource') return 'course_resource'
  return sourceType
}

/**
 * 规整证据列表。
 *
 * :param value: 待规整值。
 * :returns: 证据列表。
 */
export function normalizeAgentEvidenceList(value: unknown): AgentEvidenceItem[] {
  if (!Array.isArray(value)) return []
  return value
    .map(item => normalizeAgentEvidenceItem(item))
    .filter((item): item is AgentEvidenceItem => item !== null)
}

/**
 * 规整单条证据。
 *
 * :param value: 待规整值。
 * :returns: 证据项或 null。
 */
function normalizeAgentEvidenceItem(value: unknown): AgentEvidenceItem | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null
  }

  const record = value as Record<string, unknown>
  return {
    sourceType: normalizeAgentEvidenceSourceType(record.source_type ?? record.sourceType),
    id: normalizePositiveInt(record.id ?? record.point_id ?? record.pointId),
    title: normalizeText(record.title ?? record.name) || '未命名证据',
    summary: normalizeText(record.summary ?? record.description ?? record.text) || '课程证据',
    resourceType: normalizeText(record.resource_type ?? record.resourceType)
  }
}

/**
 * 判断是否为知识点证据。
 *
 * :param sourceType: 来源类型。
 * :returns: 是否为知识点证据。
 */
export function isAgentKnowledgeEvidence(sourceType: string): boolean {
  return normalizeAgentEvidenceSourceType(sourceType) === 'knowledge_point'
}

/**
 * 判断是否为课程资源证据。
 *
 * :param sourceType: 来源类型。
 * :returns: 是否为课程资源证据。
 */
export function isAgentCourseResourceEvidence(sourceType: string): boolean {
  return normalizeAgentEvidenceSourceType(sourceType) === 'course_resource'
}

/**
 * 判断证据是否可跳转。
 *
 * :param item: 证据项。
 * :returns: 是否可跳转。
 */
export function canJumpAgentEvidence(item: AgentEvidenceItem): boolean {
  if (isAgentKnowledgeEvidence(item.sourceType)) {
    return Boolean(item.id)
  }
  return isAgentCourseResourceEvidence(item.sourceType)
}

/**
 * 获取来源类型中文文案。
 *
 * :param sourceType: 来源类型。
 * :returns: 文案。
 */
export function getAgentEvidenceSourceTypeText(sourceType: string): string {
  if (isAgentKnowledgeEvidence(sourceType)) return '知识点证据'
  if (isAgentCourseResourceEvidence(sourceType)) return '课程资源'
  return '课程证据'
}

/**
 * 获取证据来源跳转文案。
 *
 * :param sourceType: 来源类型。
 * :returns: 文案。
 */
export function getAgentEvidenceJumpText(sourceType: string): string {
  if (isAgentKnowledgeEvidence(sourceType)) return '去知识图谱'
  if (isAgentCourseResourceEvidence(sourceType)) return '查看资源库'
  return '查看来源'
}

/**
 * 获取课程资源类型文案。
 *
 * :param resourceType: 资源类型。
 * :returns: 文案。
 */
export function getAgentEvidenceResourceTypeText(resourceType: string): string {
  return {
    video: '视频',
    document: '文档',
    link: '链接',
    exercise: '练习'
  }[normalizeText(resourceType)] || normalizeText(resourceType)
}
