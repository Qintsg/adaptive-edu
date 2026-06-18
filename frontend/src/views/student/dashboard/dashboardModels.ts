/**
 * 学生仪表盘视图模型。
 *
 * :Project: adaptive-edu
 * :File: dashboardModels.ts
 * :Author: Qintsg
 * :Date: 2026-06-13
 */
import type { StudentDashboardOverview } from '@/api/student/learning'
import {
  asRecord,
  extractList,
  formatDate,
  normalizeIdentifier,
  normalizeNumber,
  normalizeText,
  type Identifier
} from '../studentViewUtils'

export type DashboardNodeStatus = 'completed' | 'current' | 'pending' | 'locked' | 'failed'

export interface DashboardContinueNode {
  id: Identifier | null
  title: string
  knowledgePointName: string
  nodeType: string
  status: DashboardNodeStatus
  estimatedMinutes: number
  taskUrl: string
  reason: string
}

export interface DashboardTodoItem {
  kind: string
  id: Identifier | null
  title: string
  description: string
  deadline: string
  actionUrl: string
  priority: number
  tone: 'info' | 'warning' | 'success'
}

export interface DashboardWeakPoint {
  id: Identifier
  name: string
  masteryPercent: number
  chapter: string
  actionUrl: string
}

export interface DashboardActivityItem {
  date: string
  label: string
  nodeUpdates: number
  examSubmissions: number
  total: number
  intensity: number
}

export interface DashboardFeedbackSummary {
  reportId: Identifier
  examId: Identifier | null
  status: string
  summary: string
  generatedAt: string
  actionUrl: string
}

export interface DashboardAgentRunSummary {
  runId: Identifier
  runType: string
  status: string
  title: string
  updatedAt: string
  actionUrl: string
}

export interface DashboardRadarItem {
  name: string
  value: number
  max: number
}

export interface DashboardOverviewModel {
  progressPercent: number
  studyHours: number
  completedTasks: number
  totalNodes: number
  masteredPoints: number
  continueNode: DashboardContinueNode | null
  todos: DashboardTodoItem[]
  weakPoints: DashboardWeakPoint[]
  activity: DashboardActivityItem[]
  feedback: DashboardFeedbackSummary | null
  agentRun: DashboardAgentRunSummary | null
  radarData: DashboardRadarItem[]
}

/**
 * 将聚合接口响应规整为 Dashboard 视图模型。
 *
 * :param payload: 后端聚合数据。
 * :returns: Dashboard 视图模型。
 */
export function normalizeDashboardOverview(payload: unknown): DashboardOverviewModel {
  const overview = asRecord(payload) as Partial<StudentDashboardOverview>
  const progressRate = normalizeNumber(overview.progress)
  const recentMastery = extractList(overview.recent_mastery, [])
  return {
    progressPercent: clampPercent(progressRate <= 1 ? progressRate * 100 : progressRate),
    studyHours: Math.round(normalizeNumber(overview.study_time) / 60),
    completedTasks: normalizeNumber(overview.completed_nodes),
    totalNodes: normalizeNumber(overview.total_nodes),
    masteredPoints: normalizeNumber(overview.mastered_points),
    continueNode: normalizeContinueNode(overview.continue_node),
    todos: extractList(overview.todo, []).map(normalizeTodoItem).filter(isDefined),
    weakPoints: extractList(overview.weak_points, []).map(normalizeWeakPoint).filter(isDefined),
    activity: normalizeActivityList(extractList(overview.recent_activity, [])),
    feedback: normalizeFeedbackSummary(overview.latest_feedback),
    agentRun: normalizeAgentRun(overview.agent_run),
    radarData: recentMastery.map(normalizeRadarItem).filter(isDefined).slice(0, 6)
  }
}

/**
 * 将节点状态映射为页面状态。
 *
 * :param value: 后端状态。
 * :returns: 页面状态。
 */
export function normalizeDashboardStatus(value: unknown): DashboardNodeStatus {
  const status = normalizeText(value).toLowerCase()
  if (status === 'completed') return 'completed'
  if (status === 'active' || status === 'in_progress' || status === 'current') return 'current'
  if (status === 'locked') return 'locked'
  if (status === 'failed') return 'failed'
  return 'pending'
}

/**
 * 获取节点状态文本。
 *
 * :param status: 节点状态。
 * :returns: 中文状态。
 */
export function getNodeStatusText(status: DashboardNodeStatus): string {
  return {
    completed: '已完成',
    current: '学习中',
    pending: '待学习',
    locked: '未解锁',
    failed: '需复习'
  }[status]
}

/**
 * 获取节点标签类型。
 *
 * :param status: 节点状态。
 * :returns: Naive 标签类型。
 */
export function getNodeTagType(status: DashboardNodeStatus): 'success' | 'primary' | 'info' | 'warning' | 'error' {
  const types = {
    completed: 'success',
    current: 'primary',
    pending: 'info',
    locked: 'warning',
    failed: 'error'
  } as const satisfies Record<DashboardNodeStatus, 'success' | 'primary' | 'info' | 'warning' | 'error'>
  return types[status]
}

/**
 * 获取待办标签类型。
 *
 * :param kind: 待办类型。
 * :returns: Naive 标签类型。
 */
export function getTodoTagType(kind: string): 'default' | 'info' | 'warning' | 'success' {
  if (kind === 'exam') return 'warning'
  if (kind === 'knowledge') return 'info'
  if (kind === 'ability' || kind === 'habit') return 'success'
  return 'default'
}

function normalizeContinueNode(value: unknown): DashboardContinueNode | null {
  const node = asRecord(value)
  if (!Object.keys(node).length) return null
  const id = normalizeIdentifier(node.node_id ?? node.id)
  return {
    id,
    title: normalizeText(node.title) || '继续学习',
    knowledgePointName: normalizeText(node.knowledge_point_name),
    nodeType: normalizeText(node.node_type) || 'study',
    status: normalizeDashboardStatus(node.status),
    estimatedMinutes: normalizeNumber(node.estimated_minutes),
    taskUrl: normalizeText(node.task_url) || (id ? `/student/task/${id}` : '/student/learning-path'),
    reason: normalizeText(node.reason) || '按当前学习路径继续推进。'
  }
}

function normalizeTodoItem(value: unknown): DashboardTodoItem | null {
  const item = asRecord(value)
  const title = normalizeText(item.title)
  if (!title) return null
  const kind = normalizeText(item.kind) || 'task'
  return {
    kind,
    id: normalizeIdentifier(item.id),
    title,
    description: normalizeText(item.description) || '待处理学习任务。',
    deadline: normalizeText(item.deadline),
    actionUrl: normalizeText(item.action_url) || '/student/dashboard',
    priority: normalizeNumber(item.priority, 99),
    tone: kind === 'exam' ? 'warning' : 'info'
  }
}

function normalizeWeakPoint(value: unknown): DashboardWeakPoint | null {
  const item = asRecord(value)
  const id = normalizeIdentifier(item.point_id ?? item.id)
  if (id === null) return null
  return {
    id,
    name: normalizeText(item.name) || '未知知识点',
    masteryPercent: clampPercent(normalizeNumber(item.mastery_rate) * 100),
    chapter: normalizeText(item.chapter),
    actionUrl: normalizeText(item.action_url) || `/student/knowledge-map?point_id=${id}`
  }
}

function normalizeActivityList(items: unknown[]): DashboardActivityItem[] {
  const normalizedItems = items.map(item => {
    const activity = asRecord(item)
    const total = normalizeNumber(activity.total)
    return {
      date: normalizeText(activity.date),
      label: formatActivityLabel(activity.date),
      nodeUpdates: normalizeNumber(activity.node_updates),
      examSubmissions: normalizeNumber(activity.exam_submissions),
      total,
      intensity: 0
    }
  })
  const maxTotal = Math.max(...normalizedItems.map(item => item.total), 1)
  return normalizedItems.map(item => ({
    ...item,
    intensity: Math.round((item.total / maxTotal) * 100)
  }))
}

function normalizeFeedbackSummary(value: unknown): DashboardFeedbackSummary | null {
  const report = asRecord(value)
  const reportId = normalizeIdentifier(report.report_id ?? report.id)
  if (reportId === null) return null
  return {
    reportId,
    examId: normalizeIdentifier(report.exam_id),
    status: normalizeText(report.status) || 'pending',
    summary: normalizeText(report.summary) || '反馈报告正在生成或暂无摘要。',
    generatedAt: formatDate(report.generated_at),
    actionUrl: normalizeText(report.action_url) || '/student/profile'
  }
}

function normalizeAgentRun(value: unknown): DashboardAgentRunSummary | null {
  const run = asRecord(value)
  const runId = normalizeIdentifier(run.run_id ?? run.id)
  if (runId === null) return null
  return {
    runId,
    runType: normalizeText(run.run_type),
    status: normalizeText(run.status) || 'pending',
    title: normalizeText(run.title) || 'AI 学习任务',
    updatedAt: formatDate(run.updated_at),
    actionUrl: normalizeText(run.action_url) || '/student/agent-learning'
  }
}

function normalizeRadarItem(value: unknown): DashboardRadarItem | null {
  const item = asRecord(value)
  const name = normalizeText(item.name)
  if (!name) return null
  return {
    name,
    value: clampPercent(normalizeNumber(item.mastery_rate) * 100),
    max: 100
  }
}

function formatActivityLabel(value: unknown): string {
  const text = normalizeText(value)
  if (!text) return '-'
  const date = new Date(text)
  if (Number.isNaN(date.getTime())) return text
  return `${date.getMonth() + 1}/${date.getDate()}`
}

function clampPercent(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)))
}

function isDefined<T>(value: T | null): value is T {
  return value !== null
}
