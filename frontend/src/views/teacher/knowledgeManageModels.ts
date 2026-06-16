/**
 * 教师端知识图谱管理数据归一化模型。
 *
 * :Project: adaptive-edu
 * :File: knowledgeManageModels.ts
 * :Author: Qintsg
 * :Date: 2026-06-15
 */
type UnknownRecord = Record<string, unknown>

export type KnowledgeRelationType = 'prerequisite' | 'related' | 'includes' | string

export interface KnowledgeRelationTypeOption {
  label: string
  value: KnowledgeRelationType
}

export interface KnowledgePointRecord {
  pointId: string
  pointName: string
  chapterText: string
  descriptionText: string
  pointTypeText: string
  levelText: string
  tagsText: string
  cognitiveDimensionText: string
  categoryText: string
  teachingGoalText: string
  isPublished: boolean
  orderIndex: number
}

export interface KnowledgeRelationRecord {
  relationId: string
  fromPointId: string
  fromPointName: string
  toPointId: string
  toPointName: string
  relationTypeText: KnowledgeRelationType
}

export interface KnowledgeImportPreviewRow {
  rowNo: number
  pointId: string
  pointName: string
  chapter: string
  description: string
  incomingRelations: number
  outgoingRelations: number
  relationTypes: string
}

export interface KnowledgeImportRowError {
  rowNo: number
  scope: 'node' | 'relation' | string
  message: string
}

export interface KnowledgeImpactSummary {
  questionCount: number
  resourceCount: number
  pathNodeCount: number
  prerequisiteRelationCount: number
  dependentRelationCount: number
  masteryCount: number
}

export interface KnowledgeImportPreview {
  sourceName: string
  nodeCount: number
  edgeCount: number
  chapterCount: number
  relationTypes: string[]
  pointSample: string[]
  previewRows: KnowledgeImportPreviewRow[]
  rowErrors: KnowledgeImportRowError[]
  duplicateNames: string[]
  impactSummary: KnowledgeImpactSummary
  confirmRequired: boolean
  canConfirm: boolean
}

export interface KnowledgeImportResponse {
  preview: KnowledgeImportPreview
  confirm_required: boolean
  imported_nodes?: number
  imported_edges?: number
}

export interface KnowledgePointForm {
  pointName: string
  chapterText: string
  descriptionText: string
  pointTypeText: string
  levelText: string
  tagsText: string
  cognitiveDimensionText: string
  categoryText: string
  teachingGoalText: string
}

export interface KnowledgeRelationForm {
  fromPointId: string
  toPointId: string
  relationTypeText: KnowledgeRelationType
}

export interface KnowledgeGraphNode {
  id: string
  point_id: string
  name: string
  chapter: string
  description: string
  point_type: string
  level: number
  tags: string
  cognitive_dimension: string
  category: string
  teaching_goal: string
}

export interface KnowledgeGraphEdge {
  source: string
  target: string
  relation: KnowledgeRelationType
  label: string
}

export interface KnowledgeGraphPayload {
  nodes: KnowledgeGraphNode[]
  edges: KnowledgeGraphEdge[]
}

export interface KnowledgeStatistics {
  pointCount: number
  relationCount: number
  chapterCount: number
  publishedCount: number
  isolatedCount: number
}

export interface KnowledgeGraphTableRow extends KnowledgePointRecord {
  relationCount: number
  incomingCount: number
  outgoingCount: number
}

export interface KnowledgeRelationTableRow extends KnowledgeRelationRecord {
  relationLabel: string
}

export const relationTypeOptions: KnowledgeRelationTypeOption[] = [
  { label: '先修关系', value: 'prerequisite' },
  { label: '包含关系', value: 'includes' },
  { label: '相关关系', value: 'related' }
]

const relationLabelMap: Record<string, string> = {
  prerequisite: '先修关系',
  includes: '包含关系',
  part_of: '包含关系',
  related: '相关关系'
}

const isRecord = (rawValue: unknown): rawValue is UnknownRecord => {
  return Boolean(rawValue) && typeof rawValue === 'object' && !Array.isArray(rawValue)
}

const toRecord = (rawValue: unknown): UnknownRecord => isRecord(rawValue) ? rawValue : {}

/**
 * 将未知值收敛为文本。
 *
 * :param rawValue: 待收敛值。
 * :returns: 文本值。
 */
export function normalizeText(rawValue: unknown): string {
  if (typeof rawValue === 'string') return rawValue.trim()
  if (typeof rawValue === 'number') return String(rawValue)
  return ''
}

/**
 * 将未知值收敛为标识。
 *
 * :param rawValue: 待收敛值。
 * :returns: 标识文本。
 */
export function normalizeIdentifier(rawValue: unknown): string {
  return normalizeText(rawValue)
}

/**
 * 将未知值收敛为整数。
 *
 * :param rawValue: 待收敛值。
 * :param fallbackValue: 回退值。
 * :returns: 整数值。
 */
export function normalizeNumber(rawValue: unknown, fallbackValue = 0): number {
  const parsedValue = Number(rawValue)
  return Number.isFinite(parsedValue) ? parsedValue : fallbackValue
}

export function getRelationLabel(relationType: unknown): string {
  const normalizedType = normalizeText(relationType) || 'related'
  return relationLabelMap[normalizedType] || normalizedType
}

/**
 * 将未知值收敛为布尔值。
 *
 * :param rawValue: 待收敛值。
 * :param fallbackValue: 回退值。
 * :returns: 布尔值。
 */
export function normalizeBoolean(rawValue: unknown, fallbackValue = false): boolean {
  if (typeof rawValue === 'boolean') return rawValue
  if (typeof rawValue === 'number') return rawValue !== 0
  const normalized = normalizeText(rawValue).toLowerCase()
  if (!normalized) return fallbackValue
  if (['1', 'true', 'yes', 'published'].includes(normalized)) return true
  if (['0', 'false', 'no', 'draft'].includes(normalized)) return false
  return fallbackValue
}

/**
 * 从响应中抽取数组字段。
 *
 * :param rawValue: 后端响应。
 * :param keys: 候选字段名。
 * :returns: 数组。
 */
export function extractList(rawValue: unknown, keys: string[]): unknown[] {
  if (Array.isArray(rawValue)) return rawValue
  const payload = toRecord(rawValue)
  for (const key of keys) {
    const candidate = payload[key]
    if (Array.isArray(candidate)) return candidate
  }
  if (Array.isArray(payload.results)) return payload.results
  return []
}

/**
 * 抽取分页总数。
 *
 * :param rawValue: 后端响应。
 * :param fallbackValue: 回退值。
 * :returns: 总数。
 */
export function extractTotal(rawValue: unknown, fallbackValue: number): number {
  const payload = toRecord(rawValue)
  return normalizeNumber(payload.total ?? payload.count, fallbackValue)
}

const buildDefaultKnowledgePointRecord = (): KnowledgePointRecord => ({
  pointId: '',
  pointName: '',
  chapterText: '',
  descriptionText: '',
  pointTypeText: 'knowledge',
  levelText: '1',
  tagsText: '',
  cognitiveDimensionText: '',
  categoryText: '',
  teachingGoalText: '',
  isPublished: true,
  orderIndex: 0
})

const buildDefaultKnowledgeRelationRecord = (): KnowledgeRelationRecord => ({
  relationId: '',
  fromPointId: '',
  fromPointName: '',
  toPointId: '',
  toPointName: '',
  relationTypeText: 'prerequisite'
})

export function normalizeKnowledgePoint(rawValue: unknown): KnowledgePointRecord {
  const point = toRecord(rawValue)
  return {
    ...buildDefaultKnowledgePointRecord(),
    pointId: normalizeIdentifier(point.point_id ?? point.id),
    pointName: normalizeText(point.point_name ?? point.name) || '未命名知识点',
    chapterText: normalizeText(point.chapter),
    descriptionText: normalizeText(point.description),
    pointTypeText: normalizeText(point.point_type ?? point.type) || 'knowledge',
    levelText: normalizeText(point.level) || '1',
    tagsText: normalizeText(point.tags),
    cognitiveDimensionText: normalizeText(point.cognitive_dimension),
    categoryText: normalizeText(point.category),
    teachingGoalText: normalizeText(point.teaching_goal),
    isPublished: normalizeBoolean(point.is_published, true),
    orderIndex: normalizeNumber(point.order)
  }
}

export function normalizeKnowledgeRelation(rawValue: unknown): KnowledgeRelationRecord {
  const relation = toRecord(rawValue)
  return {
    ...buildDefaultKnowledgeRelationRecord(),
    relationId: normalizeIdentifier(relation.relation_id ?? relation.id),
    fromPointId: normalizeIdentifier(relation.from_point_id ?? relation.pre_point_id ?? relation.source_id ?? relation.source),
    fromPointName: normalizeText(relation.from_point_name ?? relation.pre_point_name),
    toPointId: normalizeIdentifier(relation.to_point_id ?? relation.post_point_id ?? relation.target_id ?? relation.target),
    toPointName: normalizeText(relation.to_point_name ?? relation.post_point_name),
    relationTypeText: normalizeText(relation.relation_type ?? relation.label) || 'prerequisite'
  }
}

export function normalizeKnowledgePointListPayload(rawPayload: unknown): KnowledgePointRecord[] {
  const payload = toRecord(rawPayload)
  return extractList(payload, ['points']).map((item) => normalizeKnowledgePoint(item))
}

export function normalizeKnowledgeRelationListPayload(rawPayload: unknown): KnowledgeRelationRecord[] {
  const payload = toRecord(rawPayload)
  return extractList(payload, ['relations']).map((item) => normalizeKnowledgeRelation(item))
}

export function normalizeKnowledgeImportPreview(rawPayload: unknown): KnowledgeImportPreview {
  const payload = toRecord(rawPayload)
  const previewRows = extractList(payload, ['preview_rows']).map((row, index) => {
    const previewRow = toRecord(row)
    return {
      rowNo: normalizeNumber(previewRow.row_no, index + 1),
      pointId: normalizeIdentifier(previewRow.point_id),
      pointName: normalizeText(previewRow.point_name) || '未命名知识点',
      chapter: normalizeText(previewRow.chapter) || '未分类',
      description: normalizeText(previewRow.description),
      incomingRelations: normalizeNumber(previewRow.incoming_relations),
      outgoingRelations: normalizeNumber(previewRow.outgoing_relations),
      relationTypes: normalizeText(previewRow.relation_types) || 'prerequisite'
    }
  })
  const rowErrors = extractList(payload, ['row_errors']).map((item, index) => {
    const errorItem = toRecord(item)
    return {
      rowNo: normalizeNumber(errorItem.row_no, index + 1),
      scope: normalizeText(errorItem.scope) || 'node',
      message: normalizeText(errorItem.message) || '导入行校验失败'
    }
  })
  return {
    sourceName: normalizeText(payload.source_name) || 'upload',
    nodeCount: normalizeNumber(payload.node_count),
    edgeCount: normalizeNumber(payload.edge_count),
    chapterCount: normalizeNumber(payload.chapter_count),
    relationTypes: extractList(payload, ['relation_types']).map((item) => normalizeText(item)).filter(Boolean),
    pointSample: extractList(payload, ['point_sample']).map((item) => normalizeText(item)).filter(Boolean),
    previewRows,
    rowErrors,
    duplicateNames: extractList(payload, ['duplicate_names']).map((item) => normalizeText(item)).filter(Boolean),
    impactSummary: normalizeKnowledgeImpactSummary(payload.impact_summary),
    confirmRequired: normalizeBoolean(payload.confirm_required, true),
    canConfirm: normalizeBoolean(payload.can_confirm, rowErrors.length === 0)
  }
}

export function normalizeKnowledgeImpactSummary(rawPayload: unknown): KnowledgeImpactSummary {
  const payload = toRecord(rawPayload)
  return {
    questionCount: normalizeNumber(payload.question_count ?? payload.questionCount),
    resourceCount: normalizeNumber(payload.resource_count ?? payload.resourceCount),
    pathNodeCount: normalizeNumber(payload.path_node_count ?? payload.pathNodeCount),
    prerequisiteRelationCount: normalizeNumber(payload.prerequisite_relation_count ?? payload.prerequisiteRelationCount),
    dependentRelationCount: normalizeNumber(payload.dependent_relation_count ?? payload.dependentRelationCount),
    masteryCount: normalizeNumber(payload.mastery_count ?? payload.masteryCount)
  }
}

export function normalizeKnowledgeImportResponse(rawPayload: unknown): KnowledgeImportResponse {
  const payload = toRecord(rawPayload)
  return {
    preview: normalizeKnowledgeImportPreview(payload.preview),
    confirm_required: normalizeBoolean(payload.confirm_required, true),
    imported_nodes: payload.imported_nodes === undefined ? undefined : normalizeNumber(payload.imported_nodes),
    imported_edges: payload.imported_edges === undefined ? undefined : normalizeNumber(payload.imported_edges)
  }
}

export function normalizeKnowledgeGraphPayload(rawPayload: unknown): KnowledgeGraphPayload {
  const payload = toRecord(rawPayload)
  return {
    nodes: extractList(payload, ['nodes']).map((item) => {
      const node = toRecord(item)
      return {
        id: normalizeIdentifier(node.id ?? node.point_id),
        point_id: normalizeIdentifier(node.point_id ?? node.id),
        name: normalizeText(node.name ?? node.point_name) || '未命名知识点',
        chapter: normalizeText(node.chapter),
        description: normalizeText(node.description),
        point_type: normalizeText(node.point_type ?? node.type) || 'knowledge',
        level: normalizeNumber(node.level, 1),
        tags: normalizeText(node.tags),
        cognitive_dimension: normalizeText(node.cognitive_dimension),
        category: normalizeText(node.category),
        teaching_goal: normalizeText(node.teaching_goal)
      }
    }),
    edges: extractList(payload, ['edges']).map((item) => {
      const edge = toRecord(item)
      const relation = normalizeText(edge.relation ?? edge.relation_type ?? edge.label) || 'prerequisite'
      return {
        source: normalizeIdentifier(edge.source ?? edge.source_id),
        target: normalizeIdentifier(edge.target ?? edge.target_id),
        relation,
        label: relation
      }
    })
  }
}

export function buildKnowledgePointForm(): KnowledgePointForm {
  return {
    pointName: '',
    chapterText: '',
    descriptionText: '',
    pointTypeText: 'knowledge',
    levelText: '1',
    tagsText: '',
    cognitiveDimensionText: '',
    categoryText: '',
    teachingGoalText: ''
  }
}

export function buildKnowledgeRelationForm(): KnowledgeRelationForm {
  return {
    fromPointId: '',
    toPointId: '',
    relationTypeText: 'prerequisite'
  }
}

export function buildKnowledgeStatistics(points: KnowledgePointRecord[], relations: KnowledgeRelationRecord[]): KnowledgeStatistics {
  const chapters = new Set(points.map((point) => point.chapterText || '未分类'))
  const linkedIds = new Set<string>()
  relations.forEach((relation) => {
    if (relation.fromPointId) linkedIds.add(relation.fromPointId)
    if (relation.toPointId) linkedIds.add(relation.toPointId)
  })
  const pointIds = new Set(points.map((point) => point.pointId).filter(Boolean))
  return {
    pointCount: points.length,
    relationCount: relations.length,
    chapterCount: chapters.size,
    publishedCount: points.filter((point) => point.isPublished).length,
    isolatedCount: [...pointIds].filter((pointId) => !linkedIds.has(pointId)).length
  }
}

export function buildKnowledgeGraphPayload(
  points: KnowledgePointRecord[],
  relations: KnowledgeRelationRecord[]
): KnowledgeGraphPayload {
  return {
    nodes: points.map((point) => ({
      id: point.pointId,
      point_id: point.pointId,
      name: point.pointName,
      chapter: point.chapterText,
      description: point.descriptionText,
      point_type: point.pointTypeText,
      level: normalizeNumber(point.levelText, 1),
      tags: point.tagsText,
      cognitive_dimension: point.cognitiveDimensionText,
      category: point.categoryText,
      teaching_goal: point.teachingGoalText
    })),
    edges: relations.map((relation) => ({
      source: relation.fromPointId,
      target: relation.toPointId,
      relation: relation.relationTypeText,
      label: relation.relationTypeText
    }))
  }
}

export function buildKnowledgeTableRows(
  points: KnowledgePointRecord[],
  relations: KnowledgeRelationRecord[]
): KnowledgeGraphTableRow[] {
  const outgoingCounts = new Map<string, number>()
  const incomingCounts = new Map<string, number>()
  relations.forEach((relation) => {
    outgoingCounts.set(relation.fromPointId, (outgoingCounts.get(relation.fromPointId) ?? 0) + 1)
    incomingCounts.set(relation.toPointId, (incomingCounts.get(relation.toPointId) ?? 0) + 1)
  })
  return points.map((point) => ({
    ...point,
    relationCount: (outgoingCounts.get(point.pointId) ?? 0) + (incomingCounts.get(point.pointId) ?? 0),
    incomingCount: incomingCounts.get(point.pointId) ?? 0,
    outgoingCount: outgoingCounts.get(point.pointId) ?? 0
  }))
}

export function buildKnowledgeRelationRows(relations: KnowledgeRelationRecord[]): KnowledgeRelationTableRow[] {
  return relations.map((relation) => ({
    ...relation,
    relationLabel: getRelationLabel(relation.relationTypeText)
  }))
}

export function hasPrerequisiteCycle(
  relations: KnowledgeRelationRecord[],
  sourcePointId: string,
  targetPointId: string,
  ignoredRelationId = ''
): boolean {
  const normalizedSourceId = normalizeIdentifier(sourcePointId)
  const normalizedTargetId = normalizeIdentifier(targetPointId)
  if (!normalizedSourceId || !normalizedTargetId || normalizedSourceId === normalizedTargetId) {
    return true
  }
  const adjacency = new Map<string, Set<string>>()
  relations.forEach((relation) => {
    if (normalizeIdentifier(relation.relationId) === ignoredRelationId) return
    if (normalizeText(relation.relationTypeText) !== 'prerequisite') return
    const relationSourceId = normalizeIdentifier(relation.fromPointId)
    const relationTargetId = normalizeIdentifier(relation.toPointId)
    if (!relationSourceId || !relationTargetId) return
    if (!adjacency.has(relationSourceId)) adjacency.set(relationSourceId, new Set())
    adjacency.get(relationSourceId)?.add(relationTargetId)
  })

  const stack = [normalizedTargetId]
  const visited = new Set<string>()
  while (stack.length) {
    const currentId = stack.pop() || ''
    if (currentId === normalizedSourceId) return true
    if (visited.has(currentId)) continue
    visited.add(currentId)
    stack.push(...(adjacency.get(currentId) ?? []))
  }
  return false
}

export function formatImpactSummary(summary: KnowledgeImpactSummary): string {
  return [
    `题目 ${summary.questionCount} 个`,
    `资源 ${summary.resourceCount} 个`,
    `路径节点 ${summary.pathNodeCount} 个`,
    `前置关系 ${summary.prerequisiteRelationCount} 条`,
    `后续关系 ${summary.dependentRelationCount} 条`,
    `掌握度记录 ${summary.masteryCount} 条`
  ].join('，')
}
