/**
 * 学生端 A3 个性化智能体页面模型与格式化工具。
 *
 * :Project: adaptive-edu
 * :File: agentLearningModels.ts
 * :Author: Qintsg
 * :Date: 2026-11-05
 */
import type { AgentResourceType, EffectSummary } from '@/api/student/agent'
export {
  getAgentEvidenceJumpText,
  getAgentEvidenceSourceTypeText,
  normalizeAgentEvidenceList as normalizeAgentLearningEvidenceList
} from '@/components/agent/agentEvidenceModels'
export type { AgentEvidenceItem as AgentLearningEvidenceItem } from '@/components/agent/agentEvidenceModels'

export interface AgentLearningUpdatePoint {
  knowledge_point_id: number
  knowledge_point_name: string
  current_mastery: number
}

export interface AgentLearningUpdateSummary {
  affected_knowledge_points: AgentLearningUpdatePoint[]
  profile_update: string
  path_update: string
}

export interface AgentLearningRecentFeedbackItem {
  feedback_id: number
  resource_id: number
  resource_title: string
  completed: boolean
  rating: number | null
  usefulness: 'useful' | 'neutral' | 'not_useful' | string
  difficulty: 'easy' | 'moderate' | 'hard' | string
  feedback: string
  time_spent_seconds: number | null
  created_at: string
}

export interface AgentLearningResourceQualityCheck {
  name: string
  passed: boolean
  message: string
  warning_only: boolean
}

export interface AgentLearningResourceQualityReport {
  resource_id: number
  resource_type: string
  title: string
  status: string
  score: number
  checks: AgentLearningResourceQualityCheck[]
  warnings: string[]
  errors: string[]
}

export interface AgentLearningEffectSummary {
  resource_count: number
  feedback_count: number
  completed_count: number
  completion_rate: number
  average_rating: number
  useful_count: number
  recent_feedback: AgentLearningRecentFeedbackItem[]
  update_summary: AgentLearningUpdateSummary
}

const AGENT_PROFILE_FIELD_LABELS: Record<string, string> = {
  major_or_background: '专业/背景',
  course_goal: '学习目标',
  knowledge_foundation: '基础情况',
  weaknesses: '薄弱点',
  preferred_resource: '资源偏好',
  learning_style: '学习风格',
  pace: '学习节奏',
  available_time: '可用时间',
  practice_preference: '练习偏好',
  motivation: '学习动机'
}

const AGENT_PROFILE_FIELD_PROMPTS: Record<string, string> = {
  major_or_background: '请补充你的专业或背景，例如“我是软件工程专业”。',
  course_goal: '请补充这门课的学习目标，例如“我想两周内掌握 Spark SQL”。',
  knowledge_foundation: '请补充你的基础情况，例如“零基础”“有一定基础”或“做过相关项目”。',
  weaknesses: '请补充你最需要补齐的薄弱点，例如“HDFS、MapReduce”。',
  preferred_resource: '请补充你更偏好的资源类型，例如“视频、案例、练习”。',
  learning_style: '请补充你更适合的学习方式，例如“图文讲解”“案例驱动”或“先练后讲”。',
  pace: '请补充你希望的学习节奏，例如“快速”“循序渐进”。',
  available_time: '请补充你每天或每周可投入的学习时间。',
  practice_preference: '请补充你更喜欢的练习方式，例如“先打基础”或“直接做项目”。',
  motivation: '请补充你的学习动机，例如“备考”“完成项目”或“提升就业能力”。'
}

/**
 * 收敛任意文本。
 *
 * :param value: 待规整值。
 * :returns: 文本。
 */
export function normalizeText(value: unknown): string {
  if (value === null || value === undefined) return ''
  return String(value).trim()
}

/**
 * 将任意值规整为数字。
 *
 * :param value: 待规整值。
 * :param fallback: 默认值。
 * :returns: 数字。
 */
export function normalizeNumber(value: unknown, fallback = 0): number {
  const parsedValue = Number(value)
  return Number.isFinite(parsedValue) ? parsedValue : fallback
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
 * 规整可空数字。
 *
 * :param value: 待规整值。
 * :returns: 数字或 null。
 */
function normalizeNullableNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') {
    return null
  }
  const parsedValue = Number(value)
  return Number.isFinite(parsedValue) ? parsedValue : null
}

/**
 * 规整知识点更新摘要。
 *
 * :param value: 待规整值。
 * :returns: 更新摘要。
 */
export function normalizeAgentLearningUpdateSummary(value: unknown): AgentLearningUpdateSummary {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {
      affected_knowledge_points: [],
      profile_update: '暂无画像更新说明',
      path_update: '暂无路径更新说明'
    }
  }

  const record = value as Record<string, unknown>
  const rawPoints = Array.isArray(record.affected_knowledge_points) ? record.affected_knowledge_points : []
  const affectedKnowledgePoints = rawPoints
    .map(item => normalizeAgentLearningUpdatePoint(item))
    .filter((item): item is AgentLearningUpdatePoint => item !== null)

  return {
    affected_knowledge_points: affectedKnowledgePoints,
    profile_update: normalizeText(record.profile_update) || '暂无画像更新说明',
    path_update: normalizeText(record.path_update) || '暂无路径更新说明'
  }
}

/**
 * 规整单个知识点更新项。
 *
 * :param value: 待规整值。
 * :returns: 更新项或 null。
 */
function normalizeAgentLearningUpdatePoint(value: unknown): AgentLearningUpdatePoint | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null
  }

  const record = value as Record<string, unknown>
  const knowledgePointId = normalizePositiveInt(record.knowledge_point_id ?? record.point_id ?? record.id)
  if (knowledgePointId === null) {
    return null
  }

  return {
    knowledge_point_id: knowledgePointId,
    knowledge_point_name: normalizeText(record.knowledge_point_name ?? record.point_name ?? record.name) || '未知知识点',
    current_mastery: normalizeNumber(record.current_mastery ?? record.mastery_rate ?? record.masteryRate)
  }
}

/**
 * 规整最近反馈列表。
 *
 * :param value: 待规整值。
 * :returns: 反馈列表。
 */
export function normalizeAgentLearningRecentFeedbackList(value: unknown): AgentLearningRecentFeedbackItem[] {
  if (!Array.isArray(value)) return []
  return value
    .map(item => normalizeAgentLearningRecentFeedbackItem(item))
    .filter((item): item is AgentLearningRecentFeedbackItem => item !== null)
}

/**
 * 规整单条最近反馈。
 *
 * :param value: 待规整值。
 * :returns: 反馈项或 null。
 */
function normalizeAgentLearningRecentFeedbackItem(value: unknown): AgentLearningRecentFeedbackItem | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null
  }

  const record = value as Record<string, unknown>
  const feedbackId = normalizePositiveInt(record.feedback_id ?? record.id)
  const resourceId = normalizePositiveInt(record.resource_id)
  if (feedbackId === null || resourceId === null) {
    return null
  }

  return {
    feedback_id: feedbackId,
    resource_id: resourceId,
    resource_title: normalizeText(record.resource_title ?? record.title) || '未命名资源',
    completed: Boolean(record.completed),
    rating: normalizeNullableNumber(record.rating),
    usefulness: normalizeText(record.usefulness) || 'neutral',
    difficulty: normalizeText(record.difficulty) || 'moderate',
    feedback: normalizeText(record.feedback),
    time_spent_seconds: normalizeNullableNumber(record.time_spent_seconds),
    created_at: normalizeText(record.created_at)
  }
}

/**
 * 规整质量报告资源项。
 *
 * :param value: 待规整值。
 * :returns: 质量报告列表。
 */
export function normalizeAgentLearningResourceQualityReports(value: unknown): AgentLearningResourceQualityReport[] {
  if (!Array.isArray(value)) return []
  return value
    .map(item => normalizeAgentLearningResourceQualityReport(item))
    .filter((item): item is AgentLearningResourceQualityReport => item !== null)
}

/**
 * 规整单条资源质量报告。
 *
 * :param value: 待规整值。
 * :returns: 质量报告或 null。
 */
function normalizeAgentLearningResourceQualityReport(value: unknown): AgentLearningResourceQualityReport | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null
  }

  const record = value as Record<string, unknown>
  const resourceId = normalizePositiveInt(record.resource_id)
  if (resourceId === null) {
    return null
  }

  const rawChecks = Array.isArray(record.checks) ? record.checks : []
  return {
    resource_id: resourceId,
    resource_type: normalizeText(record.resource_type),
    title: normalizeText(record.title) || '未命名资源',
    status: normalizeText(record.status) || 'warning',
    score: normalizeNumber(record.score),
    checks: rawChecks
      .map(item => normalizeAgentLearningResourceQualityCheck(item))
      .filter((item): item is AgentLearningResourceQualityCheck => item !== null),
    warnings: normalizeStringList(record.warnings),
    errors: normalizeStringList(record.errors)
  }
}

/**
 * 规整质量检查项。
 *
 * :param value: 待规整值。
 * :returns: 检查项或 null。
 */
function normalizeAgentLearningResourceQualityCheck(value: unknown): AgentLearningResourceQualityCheck | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null
  }

  const record = value as Record<string, unknown>
  return {
    name: normalizeText(record.name) || '未命名检查',
    passed: Boolean(record.passed),
    message: normalizeText(record.message),
    warning_only: Boolean(record.warning_only)
  }
}

/**
 * 规整字符串列表。
 *
 * :param value: 待规整值。
 * :returns: 字符串列表。
 */
export function normalizeStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.map(item => normalizeText(item)).filter(Boolean)
}

/**
 * 规整质量分展示文本。
 *
 * :param value: 原始分值。
 * :returns: 百分比文本。
 */
export function formatAgentQualityScore(value: unknown): string {
  const score = normalizeNumber(value)
  const percentage = score <= 1 ? score * 100 : score
  return `${Math.round(percentage)}%`
}

/**
 * 获取质量状态标签类型。
 *
 * :param status: 原始状态。
 * :returns: Naive 标签类型。
 */
export function getAgentQualityTagType(status: unknown): 'default' | 'info' | 'success' | 'warning' | 'error' {
  const normalizedStatus = normalizeText(status)
  if (normalizedStatus === 'passed' || normalizedStatus === 'completed' || normalizedStatus === 'success') {
    return 'success'
  }
  if (normalizedStatus === 'warning' || normalizedStatus === 'running') {
    return 'warning'
  }
  if (normalizedStatus === 'failed' || normalizedStatus === 'error') {
    return 'error'
  }
  return 'default'
}

/**
 * 获取质量状态中文文案。
 *
 * :param status: 原始状态。
 * :returns: 文案。
 */
export function getAgentQualityStatusText(status: unknown): string {
  const normalizedStatus = normalizeText(status)
  if (normalizedStatus === 'passed' || normalizedStatus === 'completed' || normalizedStatus === 'success') {
    return '通过'
  }
  if (normalizedStatus === 'warning' || normalizedStatus === 'running') {
    return '需复核'
  }
  if (normalizedStatus === 'failed' || normalizedStatus === 'error') {
    return '未通过'
  }
  return normalizedStatus || '未知'
}

/**
 * 获取资源类型中文文案。
 *
 * :param resourceType: 资源类型。
 * :returns: 文案。
 */
export function getAgentResourceTypeText(resourceType: AgentResourceType | string): string {
  const normalizedResourceType = normalizeText(resourceType)
  return {
    explanation: '讲解',
    mindmap: '导图',
    quiz: '练习',
    reading: '阅读',
    coding_case: '实操',
    video_script: '脚本'
  }[normalizedResourceType] || normalizedResourceType || '资源'
}

/**
 * 获取画像字段中文文案。
 *
 * :param fieldName: 字段名。
 * :returns: 文案。
 */
export function getAgentProfileFieldText(fieldName: string): string {
  const normalizedFieldName = normalizeText(fieldName)
  return AGENT_PROFILE_FIELD_LABELS[normalizedFieldName] || normalizedFieldName || '未知字段'
}

/**
 * 将画像分类值转换为中文展示文本。
 * :param fieldName: 画像字段名称。
 * :param value: 保持原始数据的字段值。
 * :returns: 中文分类或原有自由文本。
 */
export function formatAgentProfileValue(fieldName: string, value: unknown): string {
  const fieldLabels: Record<string, Record<string, string>> = {
    preferred_resource: {
      explanation: '讲解', mindmap: '导图', quiz: '练习', exercise: '练习', reading: '阅读',
      coding_case: '实操', video_script: '视频脚本', video: '视频', document: '文档', case: '案例'
    },
    learning_style: { visual: '视觉型', auditory: '听觉型', reading: '读写型', kinesthetic: '动手型' },
    pace: { slow: '慢节奏', moderate: '适中', fast: '快节奏', adaptive: '自适应' },
    practice_preference: { hands_on: '动手实操' }
  }
  if (Array.isArray(value)) {
    return value.map(item => formatAgentProfileValue(fieldName, item)).filter(Boolean).join('、')
  }
  if (value && typeof value === 'object') return JSON.stringify(value)
  const valueText = String(value ?? '').trim()
  return fieldLabels[fieldName]?.[valueText] || valueText
}

/**
 * 将资源质量检查字段转换为中文名称。
 * :param name: 后端检查字段名称。
 * :returns: 中文检查名称。
 */
export function getAgentQualityCheckText(name: string): string {
  const labels: Record<string, string> = {
    title: '标题', content: '正文', type: '资源类型', evidence: '课程证据',
    explanation_outline: '讲解结构', mindmap_structure: '导图结构', quiz_questions: '练习题与解析',
    reading_items: '阅读条目', coding_steps: '实操步骤', coding_code: '示例代码', video_shots: '视频分镜'
  }
  return labels[name] || name
}

/**
 * 获取画像字段追问提示。
 *
 * :param fieldName: 字段名。
 * :returns: 提示语。
 */
export function getAgentProfileFieldPrompt(fieldName: string): string {
  const normalizedFieldName = normalizeText(fieldName)
  return AGENT_PROFILE_FIELD_PROMPTS[normalizedFieldName] || `请补充 ${getAgentProfileFieldText(normalizedFieldName)}。`
}

/**
 * 获取反馈有用性中文文案。
 *
 * :param usefulness: 反馈值。
 * :returns: 文案。
 */
export function getAgentUsefulnessText(usefulness: string): string {
  return {
    useful: '有帮助',
    neutral: '一般',
    not_useful: '无帮助'
  }[normalizeText(usefulness)] || normalizeText(usefulness) || '未知'
}

/**
 * 获取反馈难度中文文案。
 *
 * :param difficulty: 难度值。
 * :returns: 文案。
 */
export function getAgentDifficultyText(difficulty: string): string {
  return {
    easy: '偏简单',
    moderate: '适中',
    hard: '偏困难'
  }[normalizeText(difficulty)] || normalizeText(difficulty) || '未知'
}

/**
 * 将秒数格式化为分钟文本。
 *
 * :param seconds: 学习耗时秒数。
 * :returns: 文本。
 */
export function formatAgentDuration(seconds: number | null): string {
  if (seconds === null || Number.isNaN(seconds)) return '未知'
  if (seconds < 60) return `${seconds} 秒`
  const minutes = Math.round(seconds / 60)
  return `${minutes} 分钟`
}

/**
 * 规整效果摘要。
 *
 * :param value: 原始效果摘要。
 * :returns: 规整后的对象。
 */
export function normalizeAgentEffectSummary(value: EffectSummary | null | undefined): AgentLearningEffectSummary {
  const summary = value || {
    resource_count: 0,
    feedback_count: 0,
    completed_count: 0,
    completion_rate: 0,
    average_rating: 0,
    useful_count: 0,
    recent_feedback: [],
    update_summary: {}
  }

  return {
    resource_count: normalizeNumber(summary.resource_count),
    feedback_count: normalizeNumber(summary.feedback_count),
    completed_count: normalizeNumber(summary.completed_count),
    completion_rate: normalizeNumber(summary.completion_rate),
    average_rating: normalizeNumber(summary.average_rating),
    useful_count: normalizeNumber(summary.useful_count),
    recent_feedback: normalizeAgentLearningRecentFeedbackList(summary.recent_feedback),
    update_summary: normalizeAgentLearningUpdateSummary(summary.update_summary)
  }
}
