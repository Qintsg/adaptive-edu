/**
 * 学生端 AI 助手会话与消息类型。
 *
 * :Project: adaptive-edu
 * :File: assistantTypes.ts
 * :Author: Qintsg
 * :Date: 2026-06-14
 */
import type { StudentAIMessage } from '@/composables/useStudentAIStream'
import { normalizeAIMeta, type AIMeta } from '@/components/common/aiMetaModels'

export type AssistantMessageStatus = 'streaming' | 'done' | 'stopped' | 'error'

export interface AssistantPointRelationSnapshot {
  point_id: number | null
  point_name: string
}

export interface AssistantPointSnapshot {
  point_id: number
  point_name: string
  chapter: string
  description: string
  mastery_rate: number
  prerequisites: AssistantPointRelationSnapshot[]
  postrequisites: AssistantPointRelationSnapshot[]
}

export interface AssistantSourceItem {
  id: string
  title: string
  kind: string
  url: string
  excerpt: string
  queryMode: string
  retrievalSource: string
  pointId: number | null
  pointName: string
}

export interface AssistantSessionMessage extends Omit<StudentAIMessage, 'sources' | 'matchedPoint' | 'queryModes' | 'keyPoints' | 'aiMeta' | 'status' | 'createdAt' | 'updatedAt' | 'errorMessage'> {
  id: string
  sources: AssistantSourceItem[]
  matchedPoint: AssistantPointSnapshot | null
  queryModes: string[]
  keyPoints: string[]
  aiMeta: AIMeta | null
  status: AssistantMessageStatus
  createdAt: number
  updatedAt: number
  errorMessage: string
}

export interface AssistantSessionRecord {
  id: string
  title: string
  createdAt: number
  updatedAt: number
  lastMode: string
  selectedPoint: AssistantPointSnapshot | null
  messages: AssistantSessionMessage[]
}

export interface AssistantSessionStoragePayload {
  activeSessionId: string
  sessions: AssistantSessionRecord[]
}

const ASSISTANT_MODE_LABELS: Record<string, string> = {
  graph_rag: '图谱问答',
  graph_rag_course: '课程图谱',
  neo4j_graphrag_tools: 'Neo4j 图谱证据',
  llm_fallback: '通用模型',
  error: '异常降级',
  degraded: '降级回答'
}

const ASSISTANT_QUERY_MODE_LABELS: Record<string, string> = {
  graph_tool_query: '图查询',
  graph_rag_course: '课程图谱',
  neo4j_graphrag_tools: 'Neo4j 图谱证据',
  semantic_course_search: '语义检索',
  semantic_only: '语义证据'
}

const DEFAULT_ASSISTANT_TITLE = '新对话'
const ALLOWED_SOURCE_URI_PROTOCOLS = new Set(['http:', 'https:', 'mailto:'])

/**
 * 收敛任意文本。
 *
 * :param value: 待收敛值。
 * :returns: 文本。
 */
export function normalizeText(value: unknown): string {
  if (value === null || value === undefined) return ''
  return String(value).trim()
}

/**
 * 将任意值规整为正整数。
 *
 * :param value: 待处理值。
 * :returns: 正整数或 null。
 */
export function normalizePositiveInt(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return Math.floor(value)
  }
  const text = normalizeText(value)
  if (!text || !/^\d+$/.test(text)) {
    return null
  }
  const parsedValue = Number(text)
  return Number.isFinite(parsedValue) && parsedValue > 0 ? Math.floor(parsedValue) : null
}

/**
 * 规整知识点关系项。
 *
 * :param value: 待规整值。
 * :returns: 关系项或 null。
 */
export function normalizeAssistantPointRelationSnapshot(value: unknown): AssistantPointRelationSnapshot | null {
  if (typeof value === 'string' || typeof value === 'number') {
    const pointName = normalizeText(value)
    return pointName ? { point_id: null, point_name: pointName } : null
  }

  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null
  }

  const record = value as Record<string, unknown>
  const pointId = normalizePositiveInt(record.point_id ?? record.pointId ?? record.id)
  const pointName = normalizeText(record.point_name ?? record.pointName ?? record.name)
  if (pointId === null && !pointName) {
    return null
  }

  return {
    point_id: pointId,
    point_name: pointName || (pointId !== null ? `知识点 ${pointId}` : '未知知识点')
  }
}

/**
 * 规整关系项列表。
 *
 * :param value: 待规整值。
 * :returns: 关系项列表。
 */
export function normalizeAssistantPointRelationList(value: unknown): AssistantPointRelationSnapshot[] {
  if (!Array.isArray(value)) return []
  return value
    .map(item => normalizeAssistantPointRelationSnapshot(item))
    .filter((item): item is AssistantPointRelationSnapshot => item !== null)
}

/**
 * 规整来源链接。
 *
 * :param value: 待规整值。
 * :returns: 安全链接或空串。
 */
export function normalizeAssistantSourceUrl(value: unknown): string {
  const rawUrl = normalizeText(value)
  if (!rawUrl) return ''
  if (rawUrl.startsWith('#') || rawUrl.startsWith('/') || rawUrl.startsWith('./') || rawUrl.startsWith('../')) {
    return rawUrl
  }

  try {
    const baseUrl = typeof window !== 'undefined' && window.location?.origin ? window.location.origin : 'http://localhost'
    const parsedUrl = new URL(rawUrl, baseUrl)
    return ALLOWED_SOURCE_URI_PROTOCOLS.has(parsedUrl.protocol) ? parsedUrl.toString() : ''
  } catch {
    return ''
  }
}

/**
 * 生成会话存储键。
 *
 * :param userId: 用户 ID。
 * :param courseId: 课程 ID。
 * :returns: 本地存储 key。
 */
export function buildAssistantSessionStorageKey(userId: number | string | null | undefined, courseId: number | string | null | undefined): string {
  return [
    'adaptiveedu_student_ai_sessions',
    encodeURIComponent(normalizeText(userId) || 'global'),
    encodeURIComponent(normalizeText(courseId) || 'global')
  ].join(':')
}

/**
 * 生成一条稳定的消息 ID。
 *
 * :returns: 消息 ID。
 */
export function createAssistantMessageId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `assistant-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

/**
 * 规整助手消息状态。
 *
 * :param value: 待规整值。
 * :returns: 消息状态。
 */
export function normalizeAssistantMessageStatus(value: unknown): AssistantMessageStatus {
  const status = normalizeText(value)
  if (status === 'streaming' || status === 'done' || status === 'stopped' || status === 'error') {
    return status
  }
  return 'done'
}

/**
 * 规整消息来源。
 *
 * :param value: 待规整值。
 * :returns: 来源列表。
 */
export function normalizeAssistantSourceList(value: unknown): AssistantSourceItem[] {
  if (!Array.isArray(value)) return []
  return value
    .map((item, index) => normalizeAssistantSourceItem(item, index))
    .filter((item): item is AssistantSourceItem => item !== null)
}

/**
 * 规整单条来源。
 *
 * :param value: 待规整值。
 * :param index: 顺序号。
 * :returns: 来源对象或 null。
 */
export function normalizeAssistantSourceItem(value: unknown, index: number): AssistantSourceItem | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null
  }

  const sourceRecord = value as Record<string, unknown>
  const title = normalizeText(sourceRecord.title) || '课程证据'
  const kind = normalizeText(sourceRecord.kind) || 'document'
  const excerpt = normalizeText(sourceRecord.excerpt ?? sourceRecord.summary ?? sourceRecord.description)
  const queryMode = normalizeText(sourceRecord.query_mode ?? sourceRecord.queryMode)
  const retrievalSource = normalizeText(sourceRecord.retrieval_source ?? sourceRecord.retrievalSource)
  const rawId = normalizeText(sourceRecord.id ?? sourceRecord.external_id ?? sourceRecord.doc_id) || `source-${index + 1}`
  const pointId = normalizePositiveInt(
    sourceRecord.point_id
      ?? sourceRecord.knowledge_point_id
      ?? sourceRecord.related_point_id
      ?? sourceRecord.pointId
      ?? extractPointIdFromSourceId(rawId)
  )
  const pointName = normalizeText(sourceRecord.point_name ?? sourceRecord.related_point_name ?? sourceRecord.pointName)
  const url = normalizeAssistantSourceUrl(sourceRecord.url ?? sourceRecord.link ?? sourceRecord.resource_url)

  return {
    id: rawId,
    title,
    kind,
    excerpt,
    queryMode,
    retrievalSource,
    pointId,
    pointName,
    url
  }
}

/**
 * 规整知识点快照。
 *
 * :param value: 待规整值。
 * :returns: 快照或 null。
 */
export function normalizeAssistantPointSnapshot(value: unknown): AssistantPointSnapshot | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null
  }

  const record = value as Record<string, unknown>
  const pointId = normalizePositiveInt(record.point_id ?? record.pointId)
  const pointName = normalizeText(record.point_name ?? record.pointName)
  if (pointId === null) {
    return null
  }

  return {
    point_id: pointId,
    point_name: pointName || '当前知识点',
    chapter: normalizeText(record.chapter),
    description: normalizeText(record.description),
    mastery_rate: normalizeNumber(record.mastery_rate ?? record.masteryRate),
    prerequisites: normalizeAssistantPointRelationList(record.prerequisites),
    postrequisites: normalizeAssistantPointRelationList(record.postrequisites)
  }
}

/**
 * 规整消息内容。
 *
 * :param value: 待规整值。
 * :param fallbackRole: 默认角色。
 * :returns: 规整后的消息。
 */
export function normalizeAssistantMessage(value: unknown, fallbackRole: 'assistant' | 'user' = 'assistant'): AssistantSessionMessage | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null
  }

  const record = value as Record<string, unknown>
  const role = normalizeText(record.role) === 'user' ? 'user' : fallbackRole
  const content = normalizeText(record.content)
  const status = normalizeAssistantMessageStatus(record.status ?? (role === 'user' ? 'done' : undefined))
  const sourceList = normalizeAssistantSourceList(record.sources)
  const matchedPoint = normalizeAssistantPointSnapshot(record.matchedPoint ?? record.matched_point)
  const queryModes = normalizeStringList(record.queryModes ?? record.query_modes)
  const keyPoints = normalizeStringList(record.keyPoints ?? record.key_points)
  const aiMeta = normalizeAIMeta(record.aiMeta ?? record.ai_meta)
  const createdAt = normalizeTimestamp(record.createdAt ?? record.created_at)
  const updatedAt = normalizeTimestamp(record.updatedAt ?? record.updated_at) || createdAt
  const id = normalizeText(record.id) || createAssistantMessageId()
  const errorMessage = normalizeText(record.errorMessage ?? record.error_message)

  return {
    id,
    role,
    content,
    sources: sourceList,
    matchedPoint,
    mode: normalizeText(record.mode),
    queryModes,
    keyPoints,
    aiMeta,
    streamed: Boolean(record.streamed),
    status,
    createdAt,
    updatedAt,
    errorMessage
  }
}

/**
 * 规整会话记录。
 *
 * :param value: 待规整值。
 * :returns: 会话记录或 null。
 */
export function normalizeAssistantSessionRecord(value: unknown): AssistantSessionRecord | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null
  }

  const record = value as Record<string, unknown>
  const id = normalizeText(record.id) || createAssistantMessageId()
  const selectedPoint = normalizeAssistantPointSnapshot(record.selectedPoint ?? record.selected_point)
  const rawMessages = Array.isArray(record.messages) ? record.messages : []
  const messages = rawMessages
    .map((item) => normalizeAssistantMessage(item, normalizeText((item as Record<string, unknown> | null)?.role) === 'user' ? 'user' : 'assistant'))
    .filter((item): item is AssistantSessionMessage => item !== null)

  const createdAt = normalizeTimestamp(record.createdAt ?? record.created_at) || Date.now()
  const updatedAt = normalizeTimestamp(record.updatedAt ?? record.updated_at) || createdAt
  const title = normalizeText(record.title) || buildAssistantSessionTitle(messages, selectedPoint)

  return {
    id,
    title,
    createdAt,
    updatedAt,
    lastMode: normalizeText(record.lastMode ?? record.last_mode),
    selectedPoint,
    messages
  }
}

/**
 * 规整存储载荷。
 *
 * :param value: 待规整值。
 * :returns: 载荷或 null。
 */
export function normalizeAssistantSessionStoragePayload(value: unknown): AssistantSessionStoragePayload | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null
  }

  const record = value as Record<string, unknown>
  const rawSessions = Array.isArray(record.sessions) ? record.sessions : []
  const sessions = rawSessions
    .map(normalizeAssistantSessionRecord)
    .filter((item): item is AssistantSessionRecord => item !== null)
  if (!sessions.length) {
    return null
  }

  const activeSessionId = normalizeText(record.activeSessionId ?? record.active_session_id) || sessions[0].id
  return {
    activeSessionId,
    sessions
  }
}

/**
 * 克隆消息列表，避免跨会话共享引用。
 *
 * :param messages: 待克隆消息。
 * :returns: 克隆结果。
 */
export function cloneAssistantMessages(messages: AssistantSessionMessage[]): AssistantSessionMessage[] {
  return messages.map(message => ({
    ...message,
    sources: normalizeAssistantSourceList(message.sources),
    matchedPoint: normalizeAssistantPointSnapshot(message.matchedPoint),
    queryModes: [...message.queryModes],
    keyPoints: [...message.keyPoints],
    aiMeta: normalizeAIMeta(message.aiMeta)
  }))
}

/**
 * 克隆知识点快照。
 *
 * :param point: 待克隆对象。
 * :returns: 克隆后的对象或 null。
 */
export function cloneAssistantPointSnapshot(point: AssistantPointSnapshot | null): AssistantPointSnapshot | null {
  return point ? {
    ...point,
    prerequisites: point.prerequisites.map(item => ({ ...item })),
    postrequisites: point.postrequisites.map(item => ({ ...item }))
  } : null
}

/**
 * 生成会话标题。
 *
 * :param messages: 当前消息列表。
 * :param selectedPoint: 当前知识点。
 * :returns: 会话标题。
 */
export function buildAssistantSessionTitle(messages: AssistantSessionMessage[], selectedPoint: AssistantPointSnapshot | null): string {
  const pointName = normalizeText(selectedPoint?.point_name)
  if (pointName) {
    return pointName
  }

  const firstUserMessage = messages.find(message => message.role === 'user' && normalizeText(message.content))
  if (firstUserMessage) {
    return truncateTitle(firstUserMessage.content)
  }

  return DEFAULT_ASSISTANT_TITLE
}

/**
 * 生成消息展示标题。
 *
 * :param text: 原始文本。
 * :returns: 截断后的文本。
 */
export function truncateTitle(text: string): string {
  const normalizedText = normalizeText(text).replace(/\s+/g, ' ')
  if (!normalizedText) return DEFAULT_ASSISTANT_TITLE
  return normalizedText.length > 24 ? `${normalizedText.slice(0, 24)}…` : normalizedText
}

/**
 * 统一转换为数字。
 *
 * :param value: 待转换值。
 * :param fallback: 默认值。
 * :returns: 数字。
 */
export function normalizeNumber(value: unknown, fallback = 0): number {
  const parsedValue = Number(value)
  return Number.isFinite(parsedValue) ? parsedValue : fallback
}

/**
 * 统一转换为字符串数组。
 *
 * :param value: 待转换值。
 * :returns: 字符串数组。
 */
export function normalizeStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.map(item => normalizeText(item)).filter(Boolean)
}

/**
 * 统一转换为时间戳。
 *
 * :param value: 待转换值。
 * :returns: 时间戳。
 */
export function normalizeTimestamp(value: unknown): number {
  const parsedValue = Number(value)
  return Number.isFinite(parsedValue) && parsedValue > 0 ? Math.floor(parsedValue) : Date.now()
}

/**
 * 人话化消息模式。
 *
 * :param mode: 原始模式。
 * :returns: 中文标签。
 */
export function humanizeAssistantMode(mode: unknown): string {
  const normalizedMode = normalizeText(mode)
  return ASSISTANT_MODE_LABELS[normalizedMode] || normalizedMode || '待定'
}

/**
 * 人话化检索模式。
 *
 * :param mode: 原始模式。
 * :returns: 中文标签。
 */
export function humanizeAssistantQueryMode(mode: unknown): string {
  const normalizedMode = normalizeText(mode)
  return ASSISTANT_QUERY_MODE_LABELS[normalizedMode] || normalizedMode || '未命名模式'
}

/**
 * 判断是否属于降级回答。
 *
 * :param mode: 原始模式。
 * :returns: 是否降级。
 */
export function isAssistantModeDegraded(mode: unknown): boolean {
  const normalizedMode = normalizeText(mode)
  return normalizedMode === 'llm_fallback' || normalizedMode === 'error' || normalizedMode === 'degraded'
}

/**
 * 格式化会话时间。
 *
 * :param value: 时间戳。
 * :returns: 中文时间文本。
 */
export function formatAssistantTimestamp(value: number): string {
  try {
    return new Intl.DateTimeFormat('zh-CN', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    }).format(new Date(value))
  } catch {
    return String(value)
  }
}

/**
 * 从来源 ID 中提取知识点 ID。
 *
 * :param sourceId: 来源 ID。
 * :returns: 知识点 ID 或 null。
 */
function extractPointIdFromSourceId(sourceId: string): number | null {
  const normalizedSourceId = normalizeText(sourceId)
  if (!normalizedSourceId) return null

  if (normalizedSourceId.startsWith('kp:')) {
    return normalizePositiveInt(normalizedSourceId.split(':')[1])
  }

  if (normalizedSourceId.startsWith('cypher:')) {
    const parts = normalizedSourceId.split(':')
    return normalizePositiveInt(parts[1])
  }

  return null
}
