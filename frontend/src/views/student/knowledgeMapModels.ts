/**
 * 学生知识图谱视图模型。
 *
 * :Project: adaptive-edu
 * :File: knowledgeMapModels.ts
 * :Author: Qintsg
 * :Date: 2026-06-13
 */
import { toBackendAbsoluteUrl } from '@/api/backend'

type UnknownRecord = Record<string, unknown>

export interface KnowledgeNodeModel {
  nodeId: string
  pointId: string
  pointName: string
  masteryRate: number
  chapterText: string
  nodeDescription: string
  tagsText: string
  cognitiveDimensionText: string
  categoryText: string
  teachingGoalText: string
}

export interface KnowledgeMasteryModel {
  pointId: string
  pointName: string
  masteryRate: number
  updatedAt: string
}

export interface KnowledgeEdgeModel {
  edgeId: string
  sourceNodeId: string
  targetNodeId: string
  relationTypeText: string
}

export interface RelatedKnowledgePointModel {
  pointId: string
  pointName: string
}

export interface KnowledgeResourceModel {
  resourceId: string
  resourceTitle: string
  resourceType: string
  resourceUrl: string
  durationText: string
}

export interface PointDetailModel {
  pointId: string
  pointName: string
  descriptionText: string
  masteryRate: number
  tagsText: string
  tagList: string[]
  cognitiveDimensionText: string
  categoryText: string
  teachingGoalText: string
  prerequisiteList: RelatedKnowledgePointModel[]
  postrequisiteList: RelatedKnowledgePointModel[]
  resourceList: KnowledgeResourceModel[]
  resourceCount: number
  questionCount: number
  recentPracticeText: string
  graphRagSummary: string
  graphRagSources: GraphRagSourceModel[]
  graphRagMode: string
}

export interface GraphRagSourceModel {
  title: string
  url: string
  snippet: string
}

export interface KnowledgeTreeNodeModel {
  treeId: string
  labelText: string
  pointId: string
  masteryPercent: number
  children: KnowledgeTreeNodeModel[]
}

export interface KnowledgeMapPayloadModel {
  nodes: KnowledgeNodeModel[]
  edges: KnowledgeEdgeModel[]
}

function normalizeObject(rawValue: unknown): UnknownRecord {
  return rawValue && typeof rawValue === 'object' && !Array.isArray(rawValue) ? rawValue as UnknownRecord : {}
}

export const normalizeText = (rawValue: unknown): string => {
  if (typeof rawValue === 'string') return rawValue
  if (typeof rawValue === 'number') return String(rawValue)
  return ''
}

export const normalizeIdentifier = (rawValue: unknown): string => {
  const normalizedText = normalizeText(rawValue)
  return normalizedText ? normalizedText : ''
}

const normalizeListFromPayload = (rawValue: unknown): unknown[] => Array.isArray(rawValue) ? rawValue : []

const normalizeRate = (rawValue: unknown): number => {
  const parsedValue = Number(rawValue)

  if (!Number.isFinite(parsedValue)) return 0
  if (parsedValue > 1) return Math.min(parsedValue / 100, 1)
  return Math.max(parsedValue, 0)
}

const normalizeTagList = (rawValue: unknown): string[] => {
  return normalizeText(rawValue)
    .split(',')
    .map((tagText) => normalizeText(tagText).replace(/^\s+|\s+$/g, ''))
    .filter(Boolean)
}

const buildDefaultKnowledgeNode = (): KnowledgeNodeModel => ({
  nodeId: '',
  pointId: '',
  pointName: '',
  masteryRate: 0,
  chapterText: '',
  nodeDescription: '',
  tagsText: '',
  cognitiveDimensionText: '',
  categoryText: '',
  teachingGoalText: ''
})

const normalizeKnowledgeNode = (rawNode: unknown): KnowledgeNodeModel => {
  const node = normalizeObject(rawNode)
  return {
    ...buildDefaultKnowledgeNode(),
    nodeId: normalizeIdentifier(node.id ?? node.point_id),
    pointId: normalizeIdentifier(node.point_id ?? node.id),
    pointName: normalizeText(node.point_name ?? node.name) || '未命名知识点',
    masteryRate: normalizeRate(node.mastery_rate ?? node.mastery),
    chapterText: normalizeText(node.chapter),
    nodeDescription: normalizeText(node.description),
    tagsText: normalizeText(node.tags),
    cognitiveDimensionText: normalizeText(node.cognitive_dimension),
    categoryText: normalizeText(node.category),
    teachingGoalText: normalizeText(node.teaching_goal)
  }
}

const buildDefaultKnowledgeEdge = (): KnowledgeEdgeModel => ({
  edgeId: '',
  sourceNodeId: '',
  targetNodeId: '',
  relationTypeText: 'prerequisite'
})

const normalizeKnowledgeEdge = (rawEdge: unknown): KnowledgeEdgeModel => {
  const edge = normalizeObject(rawEdge)
  const sourceNodeId = normalizeIdentifier(edge.source ?? edge.source_id ?? edge.from_point_id)
  const targetNodeId = normalizeIdentifier(edge.target ?? edge.target_id ?? edge.to_point_id)

  return {
    ...buildDefaultKnowledgeEdge(),
    edgeId: normalizeIdentifier(edge.id ?? edge.edge_id) || `${sourceNodeId}-${targetNodeId}`,
    sourceNodeId,
    targetNodeId,
    relationTypeText: normalizeText(edge.relation_type) || 'prerequisite'
  }
}

const normalizeRelatedKnowledgePoint = (rawPoint: unknown): RelatedKnowledgePointModel => {
  const point = normalizeObject(rawPoint)
  return {
    pointId: normalizeIdentifier(point.point_id ?? point.id),
    pointName: normalizeText(point.point_name ?? point.name) || '未命名知识点'
  }
}

const normalizeKnowledgeResource = (rawResource: unknown): KnowledgeResourceModel => {
  const resource = normalizeObject(rawResource)
  return {
    resourceId: normalizeIdentifier(resource.resource_id ?? resource.id),
    resourceTitle: normalizeText(resource.title ?? resource.resource_name) || '未命名资源',
    resourceType: normalizeText(resource.type ?? resource.resource_type) || 'link',
    resourceUrl: toBackendAbsoluteUrl(normalizeText(resource.url ?? resource.resource_url)),
    durationText: normalizeText(resource.duration_display)
  }
}

const normalizeGraphRagSource = (rawSource: unknown, index: number): GraphRagSourceModel => {
  const source = normalizeObject(rawSource)
  return {
    title: normalizeText(source.title ?? source.name) || `证据 ${index + 1}`,
    url: toBackendAbsoluteUrl(normalizeText(source.url ?? source.source_url)),
    snippet: normalizeText(source.snippet ?? source.content ?? source.summary)
  }
}

const buildDefaultPointDetail = (): PointDetailModel => ({
  pointId: '',
  pointName: '',
  descriptionText: '',
  masteryRate: 0,
  tagsText: '',
  tagList: [],
  cognitiveDimensionText: '',
  categoryText: '',
  teachingGoalText: '',
  prerequisiteList: [],
  postrequisiteList: [],
  resourceList: [],
  resourceCount: 0,
  questionCount: 0,
  recentPracticeText: '',
  graphRagSummary: '',
  graphRagSources: [],
  graphRagMode: ''
})

export const normalizePointDetail = (rawDetail: unknown): PointDetailModel => {
  const detail = normalizeObject(rawDetail)
  const tagsText = normalizeText(detail.tags)

  return {
    ...buildDefaultPointDetail(),
    pointId: normalizeIdentifier(detail.point_id ?? detail.id),
    pointName: normalizeText(detail.point_name ?? detail.name) || '未命名知识点',
    descriptionText: normalizeText(detail.description),
    masteryRate: normalizeRate(detail.mastery_rate),
    tagsText,
    tagList: normalizeTagList(tagsText),
    cognitiveDimensionText: normalizeText(detail.cognitive_dimension),
    categoryText: normalizeText(detail.category),
    teachingGoalText: normalizeText(detail.teaching_goal),
    prerequisiteList: normalizeListFromPayload(detail.prerequisites)
      .map((relatedPoint) => normalizeRelatedKnowledgePoint(relatedPoint)),
    postrequisiteList: normalizeListFromPayload(detail.postrequisites)
      .map((relatedPoint) => normalizeRelatedKnowledgePoint(relatedPoint)),
    resourceList: normalizeListFromPayload(detail.resources)
      .map((resourceItem) => normalizeKnowledgeResource(resourceItem)),
    resourceCount: normalizeCount(detail.resource_count, normalizeListFromPayload(detail.resources).length),
    questionCount: normalizeCount(detail.question_count, 0),
    recentPracticeText: normalizeRecentPractice(detail.recent_practice),
    graphRagSummary: normalizeText(detail.graph_rag_summary),
    graphRagSources: normalizeListFromPayload(detail.graph_rag_sources)
      .map((source, index) => normalizeGraphRagSource(source, index)),
    graphRagMode: normalizeText(detail.graph_rag_mode)
  }
}

export const normalizeMasteryPayload = (rawMasteryPayload: unknown): KnowledgeMasteryModel[] => {
  const rawPayload = normalizeObject(rawMasteryPayload)
  const masteryPayload = normalizeObject(rawPayload.data || rawMasteryPayload)
  return normalizeListFromPayload(masteryPayload.mastery)
    .map((rawItem) => {
      const item = normalizeObject(rawItem)
      return {
        pointId: normalizeIdentifier(item.point_id ?? item.knowledge_point_id),
        pointName: normalizeText(item.point_name ?? item.name),
        masteryRate: normalizeRate(item.mastery_rate ?? item.mastery),
        updatedAt: normalizeText(item.updated_at)
      }
    })
    .filter((item) => item.pointId)
}

export const applyMasteryToKnowledgeNodes = (
  knowledgeNodes: KnowledgeNodeModel[],
  masteryList: KnowledgeMasteryModel[]
): KnowledgeNodeModel[] => {
  const masteryMap = new Map(masteryList.map((masteryItem) => [masteryItem.pointId, masteryItem.masteryRate]))
  return knowledgeNodes.map((knowledgeNode) => ({
    ...knowledgeNode,
    masteryRate: masteryMap.get(knowledgeNode.pointId) ?? knowledgeNode.masteryRate
  }))
}

export const buildKnowledgeTree = (allKnowledgeNodes: KnowledgeNodeModel[]): KnowledgeTreeNodeModel[] => {
  const chapterMap = new Map<string, KnowledgeTreeNodeModel>()

  allKnowledgeNodes.forEach((knowledgeNode) => {
    const chapterText = knowledgeNode.chapterText || '其他'

    if (!chapterMap.has(chapterText)) {
      chapterMap.set(chapterText, {
        treeId: `chapter-${chapterText}`,
        labelText: chapterText,
        pointId: '',
        masteryPercent: 0,
        children: []
      })
    }

    const chapterNode = chapterMap.get(chapterText)
    if (!chapterNode) return
    chapterNode.children.push({
      treeId: `point-${knowledgeNode.pointId}`,
      labelText: knowledgeNode.pointName,
      pointId: knowledgeNode.pointId,
      masteryPercent: Math.round(knowledgeNode.masteryRate * 100),
      children: []
    })
  })

  return [...chapterMap.values()].map((chapterNode) => {
    const childCount = chapterNode.children.length
    const chapterMasteryTotal = chapterNode.children.reduce((masterySum, childNode) => {
      return masterySum + childNode.masteryPercent
    }, 0)

    return {
      ...chapterNode,
      masteryPercent: childCount ? Math.round(chapterMasteryTotal / childCount) : 0
    }
  })
}

export const normalizeKnowledgeMapPayload = (rawKnowledgeMapPayload: unknown): KnowledgeMapPayloadModel => {
  const rawPayload = normalizeObject(rawKnowledgeMapPayload)
  const knowledgeMapPayload = normalizeObject(rawPayload.data || rawKnowledgeMapPayload)
  return {
    nodes: normalizeListFromPayload(knowledgeMapPayload?.nodes)
      .map((rawNode) => normalizeKnowledgeNode(rawNode)),
    edges: normalizeListFromPayload(knowledgeMapPayload?.edges)
      .map((rawEdge) => normalizeKnowledgeEdge(rawEdge))
  }
}

export const getMasteryColor = (rate: number): string => {
  if (!rate || rate === 0) return '#7a8d87'
  if (rate >= 0.8) return '#22a06b'
  if (rate >= 0.6) return '#dd8f1d'
  return '#d45050'
}

function normalizeCount(rawValue: unknown, fallbackValue: number): number {
  const parsedValue = Number(rawValue)
  if (!Number.isFinite(parsedValue)) return fallbackValue
  return Math.max(0, Math.floor(parsedValue))
}

function normalizeRecentPractice(rawValue: unknown): string {
  const practice = normalizeObject(rawValue)
  const answeredAt = normalizeText(practice.answered_at)
  if (!answeredAt) return ''
  const statusText = practice.is_correct === true ? '正确' : practice.is_correct === false ? '错误' : '已作答'
  return `${answeredAt.slice(0, 10)} · ${statusText}`
}
