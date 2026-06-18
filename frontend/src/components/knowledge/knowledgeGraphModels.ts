/**
 * 知识图谱组件视图模型与 ECharts option 构建工具。
 *
 * :Project: adaptive-edu
 * :File: knowledgeGraphModels.ts
 * :Author: Qintsg
 * :Date: 2026-06-13
 */
import type { EChartsCoreOption as EChartsOption } from 'echarts/core'
import { toBackendAbsoluteUrl } from '@/api/backend'
import { getFluentEChartColors } from '@/theme/echarts'
import type { FluentThemeMode } from '@/theme/fluent-tokens'

type UnknownRecord = Record<string, unknown>

export interface KnowledgeGraphNodeModel {
  nodeId: string
  pointId: string
  nodeName: string
  chapterText: string
  nodeDescription: string
  masteryRate: number | null
  nodeType: string
  x?: number
  y?: number
}

export interface KnowledgeGraphEdgeModel {
  edgeId: string
  sourceNodeId: string
  targetNodeId: string
  relationType: string
}

export interface KnowledgeGraphResourceModel {
  resourceId: string
  resourceTitle: string
  resourceUrl: string
}

export interface KnowledgeGraphDataModel {
  nodes: KnowledgeGraphNodeModel[]
  edges: KnowledgeGraphEdgeModel[]
}

export interface KnowledgeGraphFilters {
  chapter: string
  masteryBand: MasteryBandValue
  keyword: string
}

export interface KnowledgeGraphOptionInput {
  data: KnowledgeGraphDataModel
  filters: KnowledgeGraphFilters
  mode: 'view' | 'edit'
  themeMode: FluentThemeMode
  targetElement?: Element | null
  zoom: number
  focusedNodeId?: string
}

export type MasteryBandValue = '' | 'weak' | 'reinforce' | 'mastered' | 'unknown'

export interface MasteryBandOption {
  label: string
  value: MasteryBandValue
}

export interface VisibleKnowledgeGraph {
  nodes: KnowledgeGraphNodeModel[]
  edges: KnowledgeGraphEdgeModel[]
  visibleNodeIds: Set<string>
  relatedNodeIds: Set<string>
}

export interface RelationColorMap {
  prerequisite?: string
  related?: string
  includes?: string
}

export interface RelationStroke {
  color: string
  dash: string | null
  width: number
}

export const masteryBandOptions: MasteryBandOption[] = [
  { label: '全部掌握度', value: '' },
  { label: '薄弱（<60%）', value: 'weak' },
  { label: '巩固（60%-79%）', value: 'reinforce' },
  { label: '已掌握（>=80%）', value: 'mastered' },
  { label: '暂无数据', value: 'unknown' }
]

function normalizeObject(value: unknown): UnknownRecord {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as UnknownRecord : {}
}

export function normalizeText(value: unknown, fallback = ''): string {
  if (Array.isArray(value)) return normalizeText(value[0], fallback)
  if (typeof value === 'string') {
    const trimmedValue = value.trim()
    return trimmedValue || fallback
  }
  if (typeof value === 'number') return String(value)
  return fallback
}

export function normalizeIdentifier(value: unknown, fallback = ''): string {
  if (Array.isArray(value)) return normalizeIdentifier(value[0], fallback)
  if (value === null || value === undefined) return fallback
  const normalizedValue = String(value).trim()
  return normalizedValue || fallback
}

export function normalizeListFromPayload(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

function normalizeOptionalNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const parsedValue = Number(value)
  if (!Number.isFinite(parsedValue)) return null
  if (parsedValue > 1) return Math.min(parsedValue / 100, 1)
  return Math.max(parsedValue, 0)
}

export function normalizeGraphNode(node: unknown, index: number): KnowledgeGraphNodeModel {
  const payload = normalizeObject(node)
  return {
    nodeId: normalizeIdentifier(payload.id ?? payload.point_id, `node-${index}`),
    pointId: normalizeIdentifier(payload.point_id ?? payload.id),
    nodeName: normalizeText(payload.name ?? payload.point_name, '未命名知识点'),
    chapterText: normalizeText(payload.chapter),
    nodeDescription: normalizeText(payload.description),
    masteryRate: normalizeOptionalNumber(payload.mastery ?? payload.masteryRate ?? payload.mastery_rate),
    nodeType: normalizeText(payload.type ?? payload.node_type, 'knowledge')
  }
}

export function normalizeGraphEdge(edge: unknown, index: number): KnowledgeGraphEdgeModel {
  const payload = normalizeObject(edge)
  return {
    edgeId: normalizeIdentifier(payload.id, `edge-${index}`),
    sourceNodeId: normalizeIdentifier(payload.source ?? payload.source_id),
    targetNodeId: normalizeIdentifier(payload.target ?? payload.target_id),
    relationType: normalizeText(payload.relation_type ?? payload.label, 'related')
  }
}

export function normalizeGraphData(rawData: { nodes?: unknown; edges?: unknown } | undefined): KnowledgeGraphDataModel {
  return {
    nodes: normalizeListFromPayload(rawData?.nodes).map((node, index) => normalizeGraphNode(node, index)),
    edges: normalizeListFromPayload(rawData?.edges).map((edge, index) => normalizeGraphEdge(edge, index))
  }
}

function normalizeResourceItem(resource: unknown, index: number): KnowledgeGraphResourceModel {
  const payload = normalizeObject(resource)
  return {
    resourceId: normalizeIdentifier(payload.resource_id ?? payload.id, `resource-${index}`),
    resourceTitle: normalizeText(payload.title, '未命名资源'),
    resourceUrl: toBackendAbsoluteUrl(normalizeText(payload.url))
  }
}

export function normalizeNodeDetail(node: KnowledgeGraphNodeModel, detail: unknown = {}): KnowledgeGraphNodeModel {
  const payload = normalizeObject(detail)
  return {
    ...node,
    nodeName: normalizeText(payload.point_name ?? payload.name, node.nodeName),
    chapterText: normalizeText(payload.chapter, node.chapterText),
    nodeDescription: normalizeText(payload.description, node.nodeDescription),
    masteryRate: normalizeOptionalNumber(payload.mastery_rate ?? payload.mastery) ?? node.masteryRate
  }
}

export function normalizeNodeResources(detail: unknown): KnowledgeGraphResourceModel[] {
  const payload = normalizeObject(detail)
  return normalizeListFromPayload(payload.resources)
    .map((resource, index) => normalizeResourceItem(resource, index))
}

export function getLinkCoordinate(
  linkDatum: Record<string, unknown>,
  endpointKey: string,
  coordinateKey: 'x' | 'y'
): number {
  const endpoint = linkDatum[endpointKey]
  if (endpoint && typeof endpoint === 'object') {
    const coordinate = Number((endpoint as Record<string, unknown>)[coordinateKey])
    return Number.isFinite(coordinate) ? coordinate : 0
  }
  return 0
}

export function getRelationStroke(relationType: string, colors: RelationColorMap = {}): RelationStroke {
  const prerequisiteColor = colors.prerequisite || 'var(--graph-link-prerequisite)'
  const relatedColor = colors.related || 'var(--graph-link-related)'
  const includesColor = colors.includes || 'var(--graph-link-includes)'

  if (relationType === 'prerequisite') return { color: prerequisiteColor, dash: null, width: 1.8 }
  if (relationType === 'related') return { color: relatedColor, dash: '2 8', width: 1.4 }
  return { color: includesColor, dash: '10 6', width: 1.3 }
}

export function getMasteryBand(masteryRate: number | null | undefined): MasteryBandValue {
  if (masteryRate === null || masteryRate === undefined) return 'unknown'
  if (masteryRate >= 0.8) return 'mastered'
  if (masteryRate >= 0.6) return 'reinforce'
  return 'weak'
}

export function getMasteryLabel(masteryRate: number | null | undefined): string {
  if (masteryRate === null || masteryRate === undefined) return '暂无掌握度'
  return `${Math.round(masteryRate * 100)}%`
}

export function filterKnowledgeGraph(
  graphData: KnowledgeGraphDataModel,
  filters: KnowledgeGraphFilters,
  focusedNodeId = ''
): VisibleKnowledgeGraph {
  const normalizedKeyword = normalizeText(filters.keyword).toLowerCase()
  const matchedNodeIds = new Set<string>()
  const normalizedFocusedNodeId = normalizeIdentifier(focusedNodeId)

  graphData.nodes.forEach((node) => {
    const chapterMatched = !filters.chapter || node.chapterText === filters.chapter
    const masteryMatched = !filters.masteryBand || getMasteryBand(node.masteryRate) === filters.masteryBand
    const keywordMatched = !normalizedKeyword
      || [node.nodeName, node.nodeDescription, node.chapterText].join(' ').toLowerCase().includes(normalizedKeyword)

    if (chapterMatched && masteryMatched && keywordMatched) {
      matchedNodeIds.add(node.nodeId)
    }
  })

  const relatedNodeIds = buildRelatedNodeIds(graphData.edges, matchedNodeIds, normalizedFocusedNodeId)
  const visibleNodeIds = new Set([...matchedNodeIds, ...relatedNodeIds])
  const visibleNodes = graphData.nodes.filter((node) => visibleNodeIds.has(node.nodeId))
  const visibleEdges = graphData.edges.filter((edge) => (
    visibleNodeIds.has(edge.sourceNodeId) && visibleNodeIds.has(edge.targetNodeId)
  ))

  return {
    nodes: visibleNodes,
    edges: visibleEdges,
    visibleNodeIds,
    relatedNodeIds
  }
}

export function buildChapterOptions(nodes: KnowledgeGraphNodeModel[]): Array<{ label: string; value: string }> {
  const chapters = new Set<string>()
  nodes.forEach((node) => {
    if (node.chapterText) chapters.add(node.chapterText)
  })
  return [...chapters]
    .sort((leftChapter, rightChapter) => leftChapter.localeCompare(rightChapter, 'zh-Hans-CN'))
    .map((chapter) => ({ label: chapter, value: chapter }))
}

export function buildKnowledgeGraphOption(input: KnowledgeGraphOptionInput): EChartsOption {
  const colors = getFluentEChartColors(input.themeMode, input.targetElement)
  const visibleGraph = filterKnowledgeGraph(input.data, input.filters, input.focusedNodeId)
  const largeGraph = visibleGraph.nodes.length > 300
  const keyword = normalizeText(input.filters.keyword).toLowerCase()
  const categories = buildCategories(visibleGraph.nodes)
  const categoryIndex = new Map(categories.map((category, index) => [category.name, index]))

  return {
    backgroundColor: 'transparent',
    animation: !largeGraph,
    tooltip: {
      trigger: 'item',
      formatter: (params: unknown) => buildTooltipContent(params)
    },
    series: [
      {
        id: 'knowledge-graph',
        name: '知识图谱',
        type: 'graph',
        layout: largeGraph ? 'circular' : 'force',
        roam: true,
        draggable: input.mode === 'edit' && !largeGraph,
        zoom: input.zoom,
        scaleLimit: { min: 0.45, max: 2.4 },
        nodeScaleRatio: 0.6,
        edgeSymbol: ['none', 'arrow'],
        edgeSymbolSize: [0, 8],
        categories,
        data: visibleGraph.nodes.map((node) => ({
          id: node.nodeId,
          name: node.nodeName,
          value: node.masteryRate ?? 0,
          category: categoryIndex.get(node.chapterText || '未分类') ?? 0,
          symbolSize: getNodeSize(node, keyword, input.focusedNodeId),
          itemStyle: {
            color: getNodeColor({
              masteryRate: node.masteryRate,
              mode: input.mode,
              themeMode: input.themeMode,
              targetElement: input.targetElement,
              fallbackCategoryColor: categories[categoryIndex.get(node.chapterText || '未分类') ?? 0]?.itemStyle?.color
            }),
            borderColor: node.nodeId === input.focusedNodeId ? colors.brand : colors.itemBorder,
            borderWidth: node.nodeId === input.focusedNodeId ? 3 : 1.5,
            opacity: getNodeOpacity(node.nodeId, visibleGraph.relatedNodeIds, input.focusedNodeId)
          },
          label: {
            show: visibleGraph.nodes.length <= 120 || node.nodeId === input.focusedNodeId,
            color: colors.textPrimary
          },
          pointId: node.pointId,
          chapterText: node.chapterText,
          masteryRate: node.masteryRate,
          nodeDescription: node.nodeDescription
        })),
        links: visibleGraph.edges.map((edge) => ({
          id: edge.edgeId,
          source: edge.sourceNodeId,
          target: edge.targetNodeId,
          name: edge.relationType,
          value: 1,
          lineStyle: getGraphLineStyle(edge.relationType, input.themeMode, input.targetElement),
          emphasis: {
            lineStyle: {
              width: 3,
              opacity: 0.95
            }
          }
        })),
        label: {
          show: visibleGraph.nodes.length <= 80,
          position: 'right',
          formatter: '{b}',
          fontSize: 12,
          overflow: 'truncate',
          width: 96
        },
        labelLayout: {
          hideOverlap: true
        },
        lineStyle: {
          opacity: largeGraph ? 0.24 : 0.46,
          curveness: 0.08
        },
        emphasis: {
          focus: 'adjacency',
          scale: 1.14,
          label: {
            show: true
          }
        },
        blur: {
          itemStyle: {
            opacity: 0.18
          },
          lineStyle: {
            opacity: 0.08
          }
        },
        force: largeGraph
          ? undefined
          : {
              initLayout: 'circular',
              repulsion: [120, 420],
              gravity: 0.08,
              edgeLength: [70, 150],
              layoutAnimation: visibleGraph.nodes.length <= 120,
              friction: 0.72
            },
        circular: largeGraph
          ? {
              rotateLabel: true
            }
          : undefined,
        progressive: largeGraph ? 600 : 0,
        progressiveThreshold: 300
      }
    ]
  }
}

function buildRelatedNodeIds(
  edges: KnowledgeGraphEdgeModel[],
  matchedNodeIds: Set<string>,
  focusedNodeId: string
): Set<string> {
  const relatedNodeIds = new Set<string>()
  edges.forEach((edge) => {
    const sourceMatched = matchedNodeIds.has(edge.sourceNodeId) || edge.sourceNodeId === focusedNodeId
    const targetMatched = matchedNodeIds.has(edge.targetNodeId) || edge.targetNodeId === focusedNodeId

    if (sourceMatched) relatedNodeIds.add(edge.targetNodeId)
    if (targetMatched) relatedNodeIds.add(edge.sourceNodeId)
  })
  return relatedNodeIds
}

function buildCategories(nodes: KnowledgeGraphNodeModel[]) {
  const chapterNames = [...new Set(nodes.map((node) => node.chapterText || '未分类'))]
    .sort((leftChapter, rightChapter) => leftChapter.localeCompare(rightChapter, 'zh-Hans-CN'))
  return chapterNames.map((chapter, index) => ({
    name: chapter,
    itemStyle: {
      color: fallbackCategoryPalette[index % fallbackCategoryPalette.length]
    }
  }))
}

function getNodeSize(node: KnowledgeGraphNodeModel, keyword: string, focusedNodeId = ''): number {
  const baseSize = node.masteryRate === null ? 30 : 34 + Math.round((node.masteryRate ?? 0) * 12)
  const keywordMatched = Boolean(keyword) && node.nodeName.toLowerCase().includes(keyword)
  if (node.nodeId === focusedNodeId) return baseSize + 12
  return keywordMatched ? baseSize + 8 : baseSize
}

function getNodeOpacity(nodeId: string, relatedNodeIds: Set<string>, focusedNodeId = ''): number {
  if (!focusedNodeId) return 1
  if (nodeId === focusedNodeId || relatedNodeIds.has(nodeId)) return 1
  return 0.42
}

function getNodeColor(input: {
  masteryRate: number | null
  mode: 'view' | 'edit'
  themeMode: FluentThemeMode
  targetElement?: Element | null
  fallbackCategoryColor?: string
}): string {
  const colors = getFluentEChartColors(input.themeMode, input.targetElement)
  if (input.mode === 'edit') return input.fallbackCategoryColor || colors.brand
  if (input.masteryRate === null || input.masteryRate === undefined) return colors.textMuted
  if (input.masteryRate >= 0.8) return colors.success
  if (input.masteryRate >= 0.6) return colors.warning
  return colors.danger
}

function getGraphLineStyle(relationType: string, mode: FluentThemeMode, targetElement?: Element | null) {
  const colors = getFluentEChartColors(mode, targetElement)
  if (relationType === 'prerequisite') {
    return { color: colors.textSecondary, width: 1.8, type: 'solid' as const, opacity: 0.58 }
  }
  if (relationType === 'related') {
    return { color: colors.info, width: 1.2, type: 'dotted' as const, opacity: 0.46 }
  }
  return { color: colors.brand, width: 1.2, type: 'dashed' as const, opacity: 0.48 }
}

function buildTooltipContent(rawParams: unknown): string {
  const params = normalizeObject(rawParams)
  const data = normalizeObject(params.data)
  const dataType = normalizeText(params.dataType)
  if (dataType === 'edge') {
    return `关系：${normalizeText(data.name ?? data.relationType ?? data.value, '关联')}`
  }
  const nodeName = normalizeText(data.name, '未命名知识点')
  const chapterText = normalizeText(data.chapterText, '未分类')
  const masteryRate = normalizeOptionalNumber(data.masteryRate)
  return [
    `<strong>${nodeName}</strong>`,
    `章节：${chapterText}`,
    `掌握度：${getMasteryLabel(masteryRate)}`
  ].join('<br/>')
}

const fallbackCategoryPalette = [
  '#0f6cbd',
  '#107c10',
  '#ca5010',
  '#8661c5',
  '#038387',
  '#c239b3',
  '#8e562e',
  '#498205'
]
