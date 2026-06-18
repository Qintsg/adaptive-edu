/**
 * 学生学习路径视图模型。
 *
 * :Project: adaptive-edu
 * :File: learningPathModels.ts
 * :Author: Qintsg
 * :Date: 2026-06-14
 */
import type { AgentRunDetail } from '@/api/student/agent'
import { extractList, normalizeIdentifier, normalizeNumber, normalizeText, type Identifier } from './studentViewUtils'

type UnknownRecord = Record<string, unknown>

export type LearningStatus = 'completed' | 'current' | 'skipped' | 'pending' | 'locked' | 'failed'
export type TimelineStatus = 'completed' | 'current' | 'pending' | 'locked'

export interface LearningPathNodeModel {
  nodeId: string
  orderIndex: number
  titleText: string
  descriptionText: string
  suggestionText: string
  goalText: string
  criterionText: string
  learningStatus: LearningStatus
  timelineStatus: TimelineStatus
  durationMinutes: number
  taskCount: number
  resourceCount: number
  pointId: string
  pointName: string
  nodeTypeText: string
  isInserted: boolean
}

export interface LearningPathStageGroupModel {
  stageId: string
  stageIndex: number
  titleText: string
  summaryText: string
  nodeCount: number
  completedCount: number
  currentCount: number
  pendingCount: number
  lockedCount: number
  estimatedMinutes: number
  progressPercent: number
  nodes: LearningPathNodeModel[]
}

export interface LearningPathOverviewModel {
  totalNodes: number
  completedNodes: number
  remainingNodes: number
  progressPercent: number
  estimatedRemainingMinutes: number
  currentNode: LearningPathNodeModel | null
  continueNode: LearningPathNodeModel | null
  allCompleted: boolean
}

export interface LearningPathPayloadModel {
  pathId: Identifier | null
  aiReason: string
  dynamic: boolean
  needAssessment: boolean
  assessmentHint: string
  generating: boolean
  nodes: LearningPathNodeModel[]
}

export interface LearningPathRefreshSummaryModel {
  pathId: Identifier | null
  aiReason: string
  dynamic: boolean
  preservedCount: number
  newCount: number
  changeSummary: {
    preservedContext: number
    removedCount: number
  }
  nodes: LearningPathNodeModel[]
}

export interface LearningPathAgentBindingModel {
  resourceId: Identifier | null
  resourceType: string
  titleText: string
  reasonText: string
  suggestedNodeId: Identifier | null
  suggestedNodeTitle: string
}

export interface LearningPathAgentSuggestionModel {
  runId: Identifier | null
  runType: string
  status: string
  titleText: string
  updatedAt: string
  applied: boolean
  pathId: Identifier | null
  resourceCount: number
  bindingCount: number
  candidateCount: number
  summaryText: string
  warnings: string[]
  bindings: LearningPathAgentBindingModel[]
}

function normalizeObject(rawValue: unknown): UnknownRecord {
  return rawValue && typeof rawValue === 'object' && !Array.isArray(rawValue) ? rawValue as UnknownRecord : {}
}

function normalizeIdentifierText(rawValue: unknown): string {
  const identifier = normalizeIdentifier(rawValue)
  return identifier === null ? '' : String(identifier)
}

export function normalizeTextOrFallback(rawValue: unknown, fallbackValue: string): string {
  const normalizedText = normalizeText(rawValue)
  return normalizedText || fallbackValue
}

function normalizeNumberOrFallback(rawValue: unknown, fallbackValue: number): number {
  const parsedValue = Number(rawValue)
  return Number.isFinite(parsedValue) ? parsedValue : fallbackValue
}

function normalizeList(rawValue: unknown): unknown[] {
  return Array.isArray(rawValue) ? rawValue : []
}

export function normalizeLearningStatus(rawStatus: unknown): LearningStatus {
  const statusText = normalizeText(rawStatus).toLowerCase()
  if (statusText === 'completed') return 'completed'
  if (statusText === 'active' || statusText === 'in_progress' || statusText === 'current') return 'current'
  if (statusText === 'locked') return 'locked'
  if (statusText === 'failed') return 'failed'
  if (statusText === 'skipped') return 'skipped'
  return 'pending'
}

function normalizeTimelineStatus(status: LearningStatus): TimelineStatus {
  if (status === 'completed') return 'completed'
  if (status === 'current' || status === 'failed') return 'current'
  if (status === 'locked') return 'locked'
  return 'pending'
}

function normalizeDurationMinutes(rawValue: unknown): number {
  const durationMinutes = normalizeNumber(rawValue, 30)
  return durationMinutes > 0 ? durationMinutes : 30
}

function buildDefaultLearningPathNode(): LearningPathNodeModel {
  return {
    nodeId: '',
    orderIndex: 0,
    titleText: '',
    descriptionText: '',
    suggestionText: '',
    goalText: '',
    criterionText: '',
    learningStatus: 'pending',
    timelineStatus: 'pending',
    durationMinutes: 30,
    taskCount: 0,
    resourceCount: 0,
    pointId: '',
    pointName: '',
    nodeTypeText: 'study',
    isInserted: false
  }
}

function normalizeLearningPathNode(rawNode: unknown): LearningPathNodeModel {
  const node = normalizeObject(rawNode)
  const learningStatus = normalizeLearningStatus(node.status)
  const tasksCount = normalizeNumberOrFallback(node.tasks_count ?? node.tasksCount, 0)
  const resourceCount = normalizeNumberOrFallback(node.resource_count ?? node.resourceCount, 0)
  return {
    ...buildDefaultLearningPathNode(),
    nodeId: normalizeIdentifierText(node.node_id ?? node.id),
    orderIndex: normalizeNumber(node.order_index ?? node.orderIndex),
    titleText: normalizeTextOrFallback(node.title, '未命名节点'),
    descriptionText: normalizeTextOrFallback(node.goal ?? node.description, '暂无描述'),
    suggestionText: normalizeText(node.suggestion),
    goalText: normalizeText(node.goal),
    criterionText: normalizeText(node.criterion),
    learningStatus,
    timelineStatus: normalizeTimelineStatus(learningStatus),
    durationMinutes: normalizeDurationMinutes(node.estimated_minutes ?? node.estimated_time),
    taskCount: tasksCount,
    resourceCount: resourceCount > 0 ? resourceCount : tasksCount,
    pointId: normalizeIdentifierText(node.knowledge_point_id ?? node.pointId),
    pointName: normalizeText(node.knowledge_point_name ?? node.pointName),
    nodeTypeText: normalizeText(node.node_type ?? node.nodeType) || 'study',
    isInserted: Boolean(node.is_inserted ?? node.isInserted)
  }
}

export function normalizeLearningPathNodes(rawNodes: unknown[]): LearningPathNodeModel[] {
  return normalizeList(rawNodes).map((node) => normalizeLearningPathNode(node))
}

function normalizeLearningPathSnapshot(rawPayload: UnknownRecord): Pick<LearningPathPayloadModel, 'pathId' | 'aiReason' | 'dynamic' | 'nodes'> {
  return {
    pathId: normalizeIdentifier(rawPayload.path_id ?? rawPayload.pathId),
    aiReason: normalizeText(rawPayload.ai_reason ?? rawPayload.reason) || '正在生成学习路径',
    dynamic: Boolean(rawPayload.dynamic),
    nodes: normalizeLearningPathNodes(extractList(rawPayload.nodes, []))
  }
}

export function normalizeLearningPathPayload(rawPayload: unknown): LearningPathPayloadModel {
  const payload = normalizeObject(rawPayload)
  const snapshot = normalizeLearningPathSnapshot(payload)
  return {
    ...snapshot,
    needAssessment: Boolean(payload.need_assessment),
    assessmentHint: normalizeText(payload.next_step_msg) || '请先完成初始评测后再进入学习路径',
    generating: Boolean(payload.generating)
  }
}

export function normalizeLearningPathRefreshSummary(rawPayload: unknown): LearningPathRefreshSummaryModel {
  const payload = normalizeObject(rawPayload)
  const snapshot = normalizeLearningPathSnapshot(payload)
  const changeSummary = normalizeObject(payload.change_summary)
  return {
    ...snapshot,
    preservedCount: normalizeNumber(payload.preserved_count),
    newCount: normalizeNumber(payload.new_count),
    changeSummary: {
      preservedContext: normalizeNumber(changeSummary.preserved_context),
      removedCount: normalizeNumber(changeSummary.removed_count)
    }
  }
}

export function normalizeLearningPathAgentSuggestion(rawPayload: AgentRunDetail | null | undefined): LearningPathAgentSuggestionModel | null {
  if (!rawPayload) return null

  const runRecord = normalizeObject(rawPayload)
  const resultPayload = normalizeObject(rawPayload.result_payload)
  const pathSuggestion = normalizeObject(resultPayload.path_suggestion)
  const pathBinding = normalizeObject(resultPayload.path_binding)
  const suggestedBindings = normalizeList(pathSuggestion.suggested_bindings).map((binding) => {
    const normalizedBinding = normalizeObject(binding)
    return {
      resourceId: normalizeIdentifier(normalizedBinding.resource_id ?? normalizedBinding.resourceId),
      resourceType: normalizeText(normalizedBinding.resource_type ?? normalizedBinding.resourceType),
      titleText: normalizeTextOrFallback(normalizedBinding.title, '未命名资源'),
      reasonText: normalizeTextOrFallback(normalizedBinding.reason, '建议应用到路径中'),
      suggestedNodeId: normalizeIdentifier(normalizedBinding.suggested_node_id ?? normalizedBinding.suggestedNodeId),
      suggestedNodeTitle: normalizeText(normalizedBinding.suggested_node_title ?? normalizedBinding.suggestedNodeTitle)
    }
  })
  const warnings = normalizeList(resultPayload.warnings)
    .map((warning) => normalizeText(warning))
    .filter((warning) => Boolean(warning))
  const applied = Boolean(pathBinding.path_id || normalizeList(pathBinding.bindings).length)
  const appliedCount = normalizeList(pathBinding.bindings).length
  const resourceCount = normalizeList(resultPayload.resources).length || normalizeList(rawPayload.resources).length

  let summaryText = '学习包已生成，建议将资源绑定到当前路径。'
  if (applied) {
    summaryText = appliedCount > 0
      ? `已应用 ${appliedCount} 个资源到学习路径。`
      : '学习包已应用到学习路径。'
  } else if (warnings.length) {
    summaryText = warnings[0]
  } else if (suggestedBindings.length) {
    summaryText = `建议将 ${suggestedBindings.length} 个资源绑定到路径节点。`
  }

  return {
    runId: normalizeIdentifier(runRecord.run_id),
    runType: normalizeText(runRecord.run_type),
    status: normalizeText(runRecord.status) || 'pending',
    titleText: normalizeTextOrFallback(runRecord.input_text, '个性化学习包'),
    updatedAt: normalizeText(runRecord.finished_at ?? runRecord.updated_at ?? runRecord.started_at),
    applied,
    pathId: normalizeIdentifier(pathBinding.path_id ?? pathSuggestion.path_id),
    resourceCount,
    bindingCount: suggestedBindings.length,
    candidateCount: normalizeList(pathSuggestion.candidate_nodes).length,
    summaryText,
    warnings,
    bindings: suggestedBindings
  }
}

export function groupLearningPathNodesByStage(nodes: LearningPathNodeModel[]): LearningPathStageGroupModel[] {
  const orderedNodes = [...nodes].sort((left, right) => {
    if (left.orderIndex !== right.orderIndex) return left.orderIndex - right.orderIndex
    return left.nodeId.localeCompare(right.nodeId)
  })
  const stageGroups: LearningPathStageGroupModel[] = []
  let currentNodes: LearningPathNodeModel[] = []
  let stageIndex = 1

  const pushStageGroup = (): void => {
    if (!currentNodes.length) return
    stageGroups.push(buildStageGroup(stageIndex, currentNodes))
    currentNodes = []
    stageIndex += 1
  }

  orderedNodes.forEach((node) => {
    currentNodes.push(node)
    if (node.nodeTypeText === 'test') {
      pushStageGroup()
    }
  })

  pushStageGroup()
  return stageGroups
}

export function buildLearningPathOverview(nodes: LearningPathNodeModel[]): LearningPathOverviewModel {
  const orderedNodes = [...nodes].sort((left, right) => {
    if (left.orderIndex !== right.orderIndex) return left.orderIndex - right.orderIndex
    return left.nodeId.localeCompare(right.nodeId)
  })
  const completedNodes = orderedNodes.filter((node) => node.timelineStatus === 'completed').length
  const totalNodes = orderedNodes.length
  const remainingNodes = Math.max(0, totalNodes - completedNodes)
  const progressPercent = totalNodes === 0 ? 0 : Math.round((completedNodes / totalNodes) * 100)
  const estimatedRemainingMinutes = orderedNodes
    .filter((node) => node.timelineStatus !== 'completed')
    .reduce((sum, node) => sum + node.durationMinutes, 0)
  const currentNode = orderedNodes.find((node) => node.timelineStatus === 'current') || null
  const lastCompletedNode = [...orderedNodes].reverse().find((node) => node.timelineStatus === 'completed') || null
  const allCompleted = totalNodes > 0 && remainingNodes === 0

  return {
    totalNodes,
    completedNodes,
    remainingNodes,
    progressPercent,
    estimatedRemainingMinutes,
    currentNode,
    continueNode: currentNode || (allCompleted ? lastCompletedNode : null),
    allCompleted
  }
}

export function getNodeTagType(status: LearningStatus): 'success' | 'primary' | 'warning' | 'info' | 'error' | 'default' {
  const types = {
    completed: 'success',
    current: 'primary',
    skipped: 'warning',
    pending: 'info',
    locked: 'warning',
    failed: 'error'
  } as const
  return types[status] || 'default'
}

export function getNodeStatusText(status: LearningStatus): string {
  const texts = {
    completed: '已完成',
    current: '学习中',
    skipped: '已跳过',
    pending: '待学习',
    locked: '未解锁',
    failed: '需复习'
  }
  return texts[status] || '待学习'
}

export function getTimelineStatusText(status: TimelineStatus): string {
  const texts = {
    completed: '已完成',
    current: '进行中',
    pending: '待学习',
    locked: '未解锁'
  }
  return texts[status]
}

function buildStageGroup(stageIndex: number, nodes: LearningPathNodeModel[]): LearningPathStageGroupModel {
  const completedCount = nodes.filter((node) => node.timelineStatus === 'completed').length
  const currentCount = nodes.filter((node) => node.timelineStatus === 'current').length
  const pendingCount = nodes.filter((node) => node.timelineStatus === 'pending').length
  const lockedCount = nodes.filter((node) => node.timelineStatus === 'locked').length
  const estimatedMinutes = nodes.reduce((sum, node) => sum + node.durationMinutes, 0)
  const firstNode = nodes[0]
  const lastNode = nodes[nodes.length - 1]
  const summaryParts = [
    `${nodes.length} 个节点`,
    `${estimatedMinutes} 分钟`
  ]
  if (firstNode && lastNode && firstNode.nodeId !== lastNode.nodeId) {
    summaryParts.push(`${firstNode.titleText} → ${lastNode.titleText}`)
  } else if (firstNode) {
    summaryParts.push(firstNode.titleText)
  }

  return {
    stageId: `stage-${stageIndex}`,
    stageIndex,
    titleText: `阶段 ${stageIndex}`,
    summaryText: summaryParts.join(' · '),
    nodeCount: nodes.length,
    completedCount,
    currentCount,
    pendingCount,
    lockedCount,
    estimatedMinutes,
    progressPercent: nodes.length === 0 ? 0 : Math.round((completedCount / nodes.length) * 100),
    nodes
  }
}
