/**
 * 管理端控制台视图模型。
 *
 * :Project: adaptive-edu
 * :File: dashboardModels.ts
 * :Author: Qintsg
 * :Date: 2026-06-17
 */
import type {
  AdminOverviewStatsResponse,
  AdminRoleDistribution,
  AdminSystemHealthResponse,
  SystemHealthCheck,
  SystemHealthStatus
} from '@/api/admin/statistics'
import type { AdminLogPayload } from '@/api/admin/log'

export interface DashboardStats {
  userCount: number
  courseCount: number
  classCount: number
  onlineRate: string
}

export type RoleKey = 'student' | 'teacher' | 'admin'

export interface RecentLog {
  id: number | string
  content: string
  time: string
}

export interface HealthCard {
  key: string
  title: string
  status: SystemHealthStatus
  statusText: string
  tagType: 'success' | 'warning' | 'error' | 'default'
  message: string
  details: Array<{ label: string; value: string }>
}

export interface NormalizedHealth {
  status: SystemHealthStatus
  statusText: string
  cards: HealthCard[]
}

/**
 * 构造默认统计数据。
 *
 * :returns: 管理端统计默认值。
 */
export function buildDefaultStats(): DashboardStats {
  return {
    userCount: 0,
    courseCount: 0,
    classCount: 0,
    onlineRate: '0%'
  }
}

/**
 * 收敛文本字段。
 *
 * :param value: 任意输入值。
 * :returns: 文本。
 */
export function normalizeText(value: unknown): string {
  if (value === null || value === undefined) return ''
  return String(value).trim()
}

/**
 * 收敛计数字段。
 *
 * :param value: 任意输入值。
 * :returns: 非负数值。
 */
export function normalizeCount(value: unknown): number {
  const numericValue = Number(value)
  return Number.isFinite(numericValue) ? Math.max(0, numericValue) : 0
}

/**
 * 收敛角色分布。
 *
 * :param distribution: 后端角色分布。
 * :returns: 稳定角色分布。
 */
export function normalizeRoleDistribution(
  distribution: AdminRoleDistribution | undefined
): Record<RoleKey, number> {
  return {
    student: normalizeCount(distribution?.student),
    teacher: normalizeCount(distribution?.teacher),
    admin: normalizeCount(distribution?.admin)
  }
}

/**
 * 收敛概览统计。
 *
 * :param payload: 后端概览统计。
 * :returns: 页面统计模型。
 */
export function normalizeOverviewStats(payload: AdminOverviewStatsResponse): {
  stats: DashboardStats
  roleDistribution: Record<RoleKey, number>
} {
  return {
    stats: {
      userCount: normalizeCount(payload.userCount ?? payload.user_count),
      courseCount: normalizeCount(payload.courseCount ?? payload.course_count),
      classCount: normalizeCount(payload.classCount ?? payload.class_count),
      onlineRate: normalizeText(payload.onlineRate ?? payload.online_rate) || '-'
    },
    roleDistribution: normalizeRoleDistribution(payload.roleDistribution ?? payload.role_distribution)
  }
}

/**
 * 收敛最近日志。
 *
 * :param log: 后端日志 payload。
 * :param index: 回退序号。
 * :param now: 当前时间，测试可注入固定值。
 * :returns: 最近活动行。
 */
export function normalizeRecentLog(log: AdminLogPayload, index: number, now: Date = new Date()): RecentLog {
  return {
    id: log.id ?? index,
    content: normalizeText(log.description ?? log.action_type_display ?? log.action_type) || '系统活动',
    time: formatRelativeTime(log.created_at, now)
  }
}

/**
 * 格式化相对时间。
 *
 * :param time: 后端时间文本。
 * :param now: 当前时间。
 * :returns: 相对时间文本。
 */
export function formatRelativeTime(time: unknown, now: Date = new Date()): string {
  const timeText = normalizeText(time)
  if (!timeText) return '-'
  const date = new Date(timeText)
  if (Number.isNaN(date.getTime())) return '-'
  const diffMinutes = Math.floor((now.getTime() - date.getTime()) / 1000 / 60)

  if (diffMinutes < 1) return '刚刚'
  if (diffMinutes < 60) return `${diffMinutes}分钟前`
  if (diffMinutes < 1440) return `${Math.floor(diffMinutes / 60)}小时前`
  return `${Math.floor(diffMinutes / 1440)}天前`
}

/**
 * 收敛系统健康面板。
 *
 * :param payload: 后端健康响应。
 * :returns: 控制台健康展示模型。
 */
export function normalizeSystemHealth(payload: AdminSystemHealthResponse | null): NormalizedHealth {
  const checks = payload?.checks ?? {}
  const cards: HealthCard[] = [
    buildDatabaseHealthCard(checks.db),
    buildNeo4jHealthCard(checks.neo4j),
    buildRagHealthCard(checks.rag),
    buildKtHealthCard(checks.kt),
    buildLlmHealthCard(checks.llm)
  ]
  const status = payload?.status ?? resolveAggregateStatus(cards)
  return {
    status,
    statusText: getHealthStatusText(status),
    cards
  }
}

/**
 * 聚合健康状态。
 *
 * :param cards: 健康卡片。
 * :returns: 聚合状态。
 */
function resolveAggregateStatus(cards: HealthCard[]): SystemHealthStatus {
  if (cards.some(card => card.status === 'error')) return 'error'
  if (cards.some(card => ['degraded', 'disabled'].includes(String(card.status)))) return 'degraded'
  return 'ok'
}

/**
 * 构建 PostgreSQL 健康卡。
 *
 * :param check: 健康检查项。
 * :returns: 卡片模型。
 */
function buildDatabaseHealthCard(check: SystemHealthCheck | undefined): HealthCard {
  const unappliedCount = normalizeCount(check?.unapplied_migration_count)
  return {
    key: 'db',
    title: 'PostgreSQL',
    status: normalizeStatus(check?.status),
    statusText: getHealthStatusText(check?.status),
    tagType: getHealthTagType(check?.status),
    message: normalizeText(check?.message) || '数据库连接与迁移状态',
    details: [
      { label: '未应用迁移', value: String(unappliedCount) }
    ]
  }
}

/**
 * 构建 Neo4j 健康卡。
 *
 * :param check: 健康检查项。
 * :returns: 卡片模型。
 */
function buildNeo4jHealthCard(check: SystemHealthCheck | undefined): HealthCard {
  const available = check?.available === true
  const rawStatus = normalizeStatus(check?.status)
  const status = rawStatus === 'ok' && available ? 'ok' : 'error'
  const unavailableMessage = 'Neo4j 不可用，知识图谱与 GraphRAG 图增强能力将直接报错'
  return {
    key: 'neo4j',
    title: 'Neo4j',
    status,
    statusText: getHealthStatusText(status),
    tagType: getHealthTagType(status),
    message: status === 'ok' && available
      ? normalizeText(check?.message) || '图数据库可用'
      : normalizeText(check?.message) || unavailableMessage,
    details: [
      { label: '强依赖', value: available ? '已连接' : '不可用' },
      { label: '图谱能力', value: available ? '可用' : '已阻断' }
    ]
  }
}

/**
 * 构建 RAG 健康卡。
 *
 * :param check: 健康检查项。
 * :returns: 卡片模型。
 */
function buildRagHealthCard(check: SystemHealthCheck | undefined): HealthCard {
  return {
    key: 'rag',
    title: 'RAG 索引',
    status: normalizeStatus(check?.status),
    statusText: getHealthStatusText(check?.status),
    tagType: getHealthTagType(check?.status),
    message: '课程 GraphRAG 索引覆盖情况',
    details: [
      { label: '课程总数', value: String(normalizeCount(check?.course_count)) },
      { label: '已索引', value: String(normalizeCount(check?.indexed_course_count)) },
      { label: '过期/缺失', value: `${normalizeCount(check?.stale_course_count)} / ${normalizeCount(check?.absent_course_count)}` },
      { label: '失败/构建中', value: `${normalizeCount(check?.failed_course_count)} / ${normalizeCount(check?.building_course_count)}` }
    ]
  }
}

/**
 * 构建 KT 健康卡。
 *
 * :param check: 健康检查项。
 * :returns: 卡片模型。
 */
function buildKtHealthCard(check: SystemHealthCheck | undefined): HealthCard {
  return {
    key: 'kt',
    title: 'KT 模型',
    status: normalizeStatus(check?.status),
    statusText: getHealthStatusText(check?.status),
    tagType: getHealthTagType(check?.status),
    message: normalizeText(check?.message) || (check?.model_exists ? 'MEFKT 模型文件已就绪' : 'MEFKT 模型文件缺失'),
    details: [
      { label: '模型文件', value: check?.model_exists ? '存在' : '缺失' },
      { label: '题目级在线', value: check?.question_online_enabled ? '启用' : '未启用' }
    ]
  }
}

/**
 * 构建 LLM 健康卡。
 *
 * :param check: 健康检查项。
 * :returns: 卡片模型。
 */
function buildLlmHealthCard(check: SystemHealthCheck | undefined): HealthCard {
  return {
    key: 'llm',
    title: 'LLM 配置',
    status: normalizeStatus(check?.status),
    statusText: getHealthStatusText(check?.status),
    tagType: getHealthTagType(check?.status),
    message: normalizeText(check?.message) || 'LLM API Key 配置状态',
    details: [
      { label: 'Key', value: check?.configured ? '已配置' : '未配置' },
      { label: 'Base URL', value: normalizeText(check?.base_url) || '-' }
    ]
  }
}

/**
 * 收敛健康状态。
 *
 * :param status: 原始状态。
 * :returns: 展示状态。
 */
function normalizeStatus(status: unknown): SystemHealthStatus {
  return normalizeText(status) || 'error'
}

/**
 * 健康状态中文文案。
 *
 * :param status: 状态。
 * :returns: 文案。
 */
export function getHealthStatusText(status: unknown): string {
  const normalized = normalizeStatus(status)
  if (normalized === 'ok') return '正常'
  if (normalized === 'degraded') return '降级'
  if (normalized === 'disabled') return '未配置'
  if (normalized === 'error') return '错误'
  return String(normalized)
}

/**
 * 健康状态标签类型。
 *
 * :param status: 状态。
 * :returns: Naive UI 标签类型。
 */
export function getHealthTagType(status: unknown): 'success' | 'warning' | 'error' | 'default' {
  const normalized = normalizeStatus(status)
  if (normalized === 'ok') return 'success'
  if (['degraded', 'disabled'].includes(String(normalized))) return 'warning'
  if (normalized === 'error') return 'error'
  return 'default'
}
