/**
 * 教师端资源管理数据归一化模型。
 *
 * :Project: adaptive-edu
 * :File: resourceManageModels.ts
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import { toBackendAbsoluteUrl } from '@/api/backend'

type UnknownRecord = Record<string, unknown>

export interface ResourceTypeOption {
  optionLabel: string
  optionValue: ResourceType
}

export type ResourceType = 'video' | 'document' | 'link'

export type ResourceTagType = 'primary' | 'success' | 'warning' | 'info'

export type ResourceProcessingStatus = 'uploaded' | 'running' | 'ready' | 'failed' | string

export type ResourceRagState = 'indexed' | 'building' | 'stale' | 'absent' | 'failed'

export type UploadQueueStatus = 'pending' | 'uploading' | 'success' | 'failed'

export interface KnowledgePointOption {
  pointId: string
  pointName: string
}

export interface ResourceRecord {
  resourceId: string
  titleText: string
  resourceTypeText: string
  typeLabel: string
  typeTagType: ResourceTagType
  pointId: string
  pointNameText: string
  pointIdList: string[]
  pointOptions: KnowledgePointOption[]
  linkUrl: string
  fileUrl: string
  previewUrl: string
  descriptionText: string
  createdAtText: string
  processingStatus: ResourceProcessingStatus
  processingMessage: string
  ragState: ResourceRagState
  ragLabel: string
  ragTagType: ResourceTagType | 'error'
  ragReason: string
}

export interface ResourceListPayload {
  records: ResourceRecord[]
  totalCount: number
}

export interface ResourceForm {
  resourceId: string
  titleText: string
  resourceType: '' | ResourceType
  pointId: string
  linkUrl: string
  descriptionText: string
  fileObject: File | null
}

export interface ResourceUploadQueueItem {
  queueId: string
  file: File
  fileName: string
  resourceType: ResourceType
  titleText: string
  pointId: string
  descriptionText: string
  progressPercent: number
  status: UploadQueueStatus
  statusLabel: string
  errorMessage: string
}

export interface ResourceRagStatusSummary {
  courseId: string
  state: ResourceRagState
  stateLabel: string
  tagType: ResourceTagType | 'error'
  indexedAtText: string
  documentCount: number
  resourceCount: number
  resourceIndexedCount: number
  staleReason: string
  isBuilding: boolean
  resources: ResourceRagResourceStatus[]
}

export interface ResourceRagResourceStatus {
  resourceId: string
  state: ResourceRagState
  label: string
  tagType: ResourceTagType | 'error'
  reason: string
}

export const resourceTypeOptions: ResourceTypeOption[] = [
  { optionLabel: '视频', optionValue: 'video' },
  { optionLabel: '文档', optionValue: 'document' },
  { optionLabel: '链接', optionValue: 'link' }
]

export const fileSizeLimits: Record<ResourceType, number> = {
  video: 500 * 1024 * 1024,
  document: 50 * 1024 * 1024,
  link: 0
}

const acceptTypes: Record<ResourceType, string> = {
  video: '.mp4,.webm,.ogg',
  document: '.pdf,.doc,.docx,.ppt,.pptx',
  link: ''
}

const resourceTypeLabelMap: Record<ResourceType, string> = {
  video: '视频',
  document: '文档',
  link: '链接'
}

const resourceTypeTagMap: Record<ResourceType, ResourceTagType> = {
  video: 'primary',
  document: 'success',
  link: 'warning'
}

const ragStateLabelMap: Record<ResourceRagState, string> = {
  indexed: '已索引',
  building: '索引中',
  stale: '待刷新',
  absent: '未索引',
  failed: '索引失败'
}

const ragStateTagMap: Record<ResourceRagState, ResourceTagType | 'error'> = {
  indexed: 'success',
  building: 'info',
  stale: 'warning',
  absent: 'warning',
  failed: 'error'
}

const uploadStatusLabelMap: Record<UploadQueueStatus, string> = {
  pending: '等待上传',
  uploading: '上传中',
  success: '上传完成',
  failed: '上传失败'
}

/**
 * 判断值是否为普通对象。
 *
 * :param rawValue: 待判断值。
 * :returns: 普通对象返回 true。
 */
const isRecord = (rawValue: unknown): rawValue is UnknownRecord => {
  return Boolean(rawValue) && typeof rawValue === 'object' && !Array.isArray(rawValue)
}

/**
 * 将未知值收敛为对象。
 *
 * :param rawValue: 待收敛值。
 * :returns: 普通对象或空对象。
 */
const toRecord = (rawValue: unknown): UnknownRecord => isRecord(rawValue) ? rawValue : {}

/**
 * 将未知值收敛为文本。
 *
 * :param rawValue: 待收敛值。
 * :returns: 文本值。
 */
export const normalizeText = (rawValue: unknown): string => {
  if (typeof rawValue === 'string') return rawValue
  if (typeof rawValue === 'number') return String(rawValue)
  return ''
}

const normalizeIdentifier = (rawValue: unknown): string => normalizeText(rawValue).trim()

const normalizeNumber = (rawValue: unknown, fallbackValue = 0): number => {
  const parsedValue = Number(rawValue)
  return Number.isFinite(parsedValue) ? parsedValue : fallbackValue
}

const normalizeListFromPayload = (rawValue: unknown): unknown[] => Array.isArray(rawValue) ? rawValue : []

const isKnownResourceType = (rawValue: string): rawValue is ResourceType => {
  return rawValue === 'video' || rawValue === 'document' || rawValue === 'link'
}

const isKnownRagState = (rawValue: string): rawValue is ResourceRagState => {
  return ['indexed', 'building', 'stale', 'absent', 'failed'].includes(rawValue)
}

const normalizeResourceType = (rawValue: unknown): ResourceType | string => {
  const resourceTypeText = normalizeText(rawValue).trim()
  return resourceTypeText || 'document'
}

const resolveResourceTypeLabel = (resourceTypeText: string): string => {
  return isKnownResourceType(resourceTypeText) ? resourceTypeLabelMap[resourceTypeText] : resourceTypeText
}

const resolveResourceTypeTag = (resourceTypeText: string): ResourceTagType => {
  return isKnownResourceType(resourceTypeText) ? resourceTypeTagMap[resourceTypeText] : 'info'
}

const buildDefaultKnowledgePointOption = (): KnowledgePointOption => ({
  pointId: '',
  pointName: ''
})

const buildDefaultResourceRecord = (): ResourceRecord => ({
  resourceId: '',
  titleText: '',
  resourceTypeText: 'document',
  typeLabel: '文档',
  typeTagType: 'success',
  pointId: '',
  pointNameText: '',
  pointIdList: [],
  pointOptions: [],
  linkUrl: '',
  fileUrl: '',
  previewUrl: '',
  descriptionText: '',
  createdAtText: '',
  processingStatus: 'uploaded',
  processingMessage: '',
  ragState: 'absent',
  ragLabel: ragStateLabelMap.absent,
  ragTagType: ragStateTagMap.absent,
  ragReason: ''
})

const normalizeKnowledgePointOption = (rawPoint: unknown): KnowledgePointOption => {
  const point = toRecord(rawPoint)
  return {
    ...buildDefaultKnowledgePointOption(),
    pointId: normalizeIdentifier(point.point_id ?? point.knowledge_point_id ?? point.id),
    pointName: normalizeText(point.point_name ?? point.name) || '未命名知识点'
  }
}

const normalizeResourcePointOptions = (rawPoints: unknown): KnowledgePointOption[] => {
  return normalizeListFromPayload(rawPoints)
    .map((rawPoint) => normalizeKnowledgePointOption(rawPoint))
}

const resolvePrimaryPointId = (rawResource: UnknownRecord, pointOptions: KnowledgePointOption[]): string => {
  const explicitPointId = normalizeIdentifier(rawResource.point_id ?? rawResource.knowledge_point_id)
  return explicitPointId || pointOptions[0]?.pointId || ''
}

const resolvePointNameText = (pointOptions: KnowledgePointOption[], rawPointName: unknown): string => {
  if (pointOptions.length) {
    return pointOptions.map((pointOption) => pointOption.pointName).filter(Boolean).join(', ')
  }
  return normalizeText(rawPointName)
}

/**
 * 将后端资源记录收敛为页面视图模型。
 *
 * :param rawResource: 后端资源 payload。
 * :returns: 资源记录视图模型。
 */
export const normalizeResourceRecord = (rawResource: unknown): ResourceRecord => {
  const resource = toRecord(rawResource)
  const pointOptions = normalizeResourcePointOptions(resource.points ?? resource.knowledge_points)
  const resourceTypeText = normalizeResourceType(resource.resource_type ?? resource.type)
  const linkUrl = toBackendAbsoluteUrl(normalizeText(resource.url).trim())
  const fileUrl = toBackendAbsoluteUrl(normalizeText(resource.file).trim())
  const processingStatus = normalizeText(resource.processing_status).trim() || 'uploaded'

  return {
    ...buildDefaultResourceRecord(),
    resourceId: normalizeIdentifier(resource.resource_id ?? resource.id),
    titleText: normalizeText(resource.title),
    resourceTypeText,
    typeLabel: resolveResourceTypeLabel(resourceTypeText),
    typeTagType: resolveResourceTypeTag(resourceTypeText),
    pointId: resolvePrimaryPointId(resource, pointOptions),
    pointNameText: resolvePointNameText(pointOptions, resource.point_name),
    pointIdList: pointOptions.map((pointOption) => pointOption.pointId).filter(Boolean),
    pointOptions,
    linkUrl,
    fileUrl,
    previewUrl: linkUrl || fileUrl,
    descriptionText: normalizeText(resource.description),
    createdAtText: normalizeText(resource.created_at),
    processingStatus,
    processingMessage: normalizeText(resource.processing_message),
    ragState: 'absent',
    ragLabel: ragStateLabelMap.absent,
    ragTagType: ragStateTagMap.absent,
    ragReason: ''
  }
}

const normalizeRagState = (rawState: unknown): ResourceRagState => {
  const stateText = normalizeText(rawState).trim()
  return isKnownRagState(stateText) ? stateText : 'absent'
}

const normalizeRagResourceStatus = (rawStatus: unknown): ResourceRagResourceStatus => {
  const status = toRecord(rawStatus)
  const state = normalizeRagState(status.state)
  return {
    resourceId: normalizeIdentifier(status.resource_id ?? status.id),
    state,
    label: ragStateLabelMap[state],
    tagType: ragStateTagMap[state],
    reason: normalizeText(status.reason)
  }
}

/**
 * 将课程 RAG 状态收敛为页面摘要。
 *
 * :param rawStatus: 后端 RAG 状态 payload。
 * :returns: 页面可展示摘要。
 */
export const normalizeResourceRagStatusSummary = (rawStatus: unknown): ResourceRagStatusSummary => {
  const status = toRecord(rawStatus)
  const state = normalizeRagState(status.state)
  return {
    courseId: normalizeIdentifier(status.course_id),
    state,
    stateLabel: ragStateLabelMap[state],
    tagType: ragStateTagMap[state],
    indexedAtText: normalizeText(status.indexed_at),
    documentCount: normalizeNumber(status.document_count),
    resourceCount: normalizeNumber(status.resource_count),
    resourceIndexedCount: normalizeNumber(status.resource_indexed_count),
    staleReason: normalizeText(status.stale_reason),
    isBuilding: Boolean(status.is_building),
    resources: normalizeListFromPayload(status.resources).map((rawResourceStatus) => (
      normalizeRagResourceStatus(rawResourceStatus)
    ))
  }
}

/**
 * 合并资源列表和 RAG 状态。
 *
 * :param records: 资源列表。
 * :param ragSummary: RAG 状态摘要。
 * :returns: 带 RAG 徽标字段的资源列表。
 */
export const applyRagStatusToResources = (
  records: ResourceRecord[],
  ragSummary: ResourceRagStatusSummary | null
): ResourceRecord[] => {
  if (!ragSummary) return records
  const statusByResourceId = new Map(
    ragSummary.resources.map((resourceStatus) => [resourceStatus.resourceId, resourceStatus])
  )
  return records.map((record) => {
    const resourceStatus = statusByResourceId.get(record.resourceId)
    if (!resourceStatus) return record
    return {
      ...record,
      ragState: resourceStatus.state,
      ragLabel: resourceStatus.label,
      ragTagType: resourceStatus.tagType,
      ragReason: resourceStatus.reason
    }
  })
}

/**
 * 构造多文件上传队列项。
 *
 * :param file: 浏览器文件对象。
 * :param resourceType: 资源类型。
 * :param pointId: 默认绑定知识点。
 * :returns: 上传队列项。
 */
export const buildUploadQueueItem = (
  file: File,
  resourceType: ResourceType,
  pointId: string
): ResourceUploadQueueItem => ({
  queueId: `${file.name}-${file.size}-${file.lastModified}`,
  file,
  fileName: file.name,
  resourceType,
  titleText: file.name.replace(/\.[^.]+$/, ''),
  pointId,
  descriptionText: '',
  progressPercent: 0,
  status: 'pending',
  statusLabel: uploadStatusLabelMap.pending,
  errorMessage: ''
})

/**
 * 更新上传队列项状态。
 *
 * :param item: 原队列项。
 * :param status: 新状态。
 * :param progressPercent: 上传进度。
 * :param errorMessage: 错误信息。
 * :returns: 新队列项。
 */
export const updateUploadQueueItemStatus = (
  item: ResourceUploadQueueItem,
  status: UploadQueueStatus,
  progressPercent = item.progressPercent,
  errorMessage = ''
): ResourceUploadQueueItem => ({
  ...item,
  status,
  statusLabel: uploadStatusLabelMap[status],
  progressPercent: Math.max(0, Math.min(100, Math.round(progressPercent))),
  errorMessage
})

/**
 * 将资源列表响应收敛为分页视图模型。
 *
 * :param rawPayload: 后端列表 payload。
 * :returns: 资源分页结果。
 */
export const normalizeResourceListPayload = (rawPayload: unknown): ResourceListPayload => {
  const payload = toRecord(rawPayload)
  return {
    records: normalizeListFromPayload(payload.resources)
    .map((rawResource) => normalizeResourceRecord(rawResource)),
    totalCount: normalizeNumber(payload.total)
  }
}

/**
 * 将知识点列表响应收敛为下拉选项。
 *
 * :param rawPayload: 后端知识点列表 payload。
 * :returns: 知识点选项列表。
 */
export const normalizeKnowledgePointListPayload = (rawPayload: unknown): KnowledgePointOption[] => {
  const payload = toRecord(rawPayload)
  return normalizeListFromPayload(payload.points)
    .map((rawPoint) => normalizeKnowledgePointOption(rawPoint))
}

export const buildDefaultResourceForm = (): ResourceForm => ({
  resourceId: '',
  titleText: '',
  resourceType: '',
  pointId: '',
  linkUrl: '',
  descriptionText: '',
  fileObject: null
})

export const getAcceptTypes = (type: ResourceForm['resourceType']): string => {
  return type && isKnownResourceType(type) ? acceptTypes[type] : ''
}

export const getUploadTipText = (resourceType: ResourceForm['resourceType']): string => {
  return resourceType === 'video'
    ? '支持 mp4, webm, ogg 格式，最大 500MB'
    : '支持 pdf, doc, docx, ppt, pptx 格式，最大 50MB'
}

export const formatTime = (timeStr: string): string => {
  if (!timeStr) return '-'
  return new Date(timeStr).toLocaleDateString('zh-CN')
}
