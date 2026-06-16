/**
 * 教师端知识图谱管理 API。
 *
 * :Project: adaptive-edu
 * :File: knowledge.ts
 * :Author: Qintsg
 * :Date: 2026-06-15
 */
import type { AxiosProgressEvent } from 'axios'
import request from '../index'

type Identifier = number | string
type QueryParams = Record<string, string | number | boolean | null | undefined>

export interface KnowledgeMapImportPreview {
  source_name: string
  node_count: number
  edge_count: number
  chapter_count: number
  relation_types: string[]
  point_sample: string[]
  preview_rows: Array<Record<string, unknown>>
  row_errors?: Array<Record<string, unknown>>
  duplicate_names?: string[]
  impact_summary?: Record<string, number>
  confirm_required?: boolean
  can_confirm?: boolean
}

export interface KnowledgeMapImportResponse {
  imported_nodes?: number
  imported_edges?: number
  preview: KnowledgeMapImportPreview
  confirm_required: boolean
}

export type RagIndexState = 'indexed' | 'building' | 'stale' | 'absent' | 'failed'

export interface TeacherCourseRagResourceStatus {
  resource_id: number | string
  title: string
  resource_type: string
  state: RagIndexState
  reason?: string
  processing_status?: string
  processing_message?: string
  updated_at?: string | null
}

export interface TeacherCourseRagStatus {
  course_id: number | string
  state: RagIndexState
  indexed_at?: string | null
  document_count: number
  resource_count: number
  resource_indexed_count: number
  stale_reason?: string
  index_path?: string
  is_building: boolean
  artifacts?: Record<string, unknown>
  resources: TeacherCourseRagResourceStatus[]
}

export interface KnowledgePointMutationPayload {
  course_id?: Identifier
  point_name: string
  chapter?: string
  description?: string
  point_type?: string
  level?: number
  tags?: string
  cognitive_dimension?: string
  category?: string
  teaching_goal?: string
  is_published?: boolean
}

export interface KnowledgeRelationMutationPayload {
  course_id: Identifier
  from_point_id: Identifier
  to_point_id: Identifier
  relation_type: string
}

export interface KnowledgeGraphSavePayload {
  nodes: Array<Record<string, unknown>>
  edges: Array<Record<string, unknown>>
}

export function getKnowledgePoints(courseId: Identifier, params: QueryParams = {}) {
  return request.get('/api/teacher/knowledge-points', {
    params: { course_id: courseId, ...params }
  })
}

export function getKnowledgePointDetail(pointId: Identifier) {
  return request.get(`/api/teacher/knowledge-points/${pointId}`)
}

export function createKnowledgePoint(data: KnowledgePointMutationPayload) {
  return request.post('/api/teacher/knowledge-points/create', data)
}

export function updateKnowledgePoint(pointId: Identifier, data: KnowledgePointMutationPayload) {
  return request.put(`/api/teacher/knowledge-points/${pointId}`, data)
}

export function deleteKnowledgePoint(pointId: Identifier) {
  return request.delete(`/api/teacher/knowledge-points/${pointId}/delete`)
}

export function getKnowledgeRelations(courseId: Identifier) {
  return request.get('/api/teacher/knowledge-relations', {
    params: { course_id: courseId }
  })
}

export function createKnowledgeRelation(data: KnowledgeRelationMutationPayload) {
  return request.post('/api/teacher/knowledge-relations/create', data)
}

export function deleteKnowledgeRelation(relationId: Identifier) {
  return request.delete(`/api/teacher/knowledge-relations/${relationId}`)
}

export function updateKnowledgeRelation(relationId: Identifier, data: KnowledgeRelationMutationPayload) {
  return request.put(`/api/teacher/knowledge-relations/${relationId}`, data)
}

export function importKnowledgeMap(courseId: Identifier, file: File, confirm = false) {
  const formData = new FormData()
  formData.append('file', file)
  formData.append('course_id', String(courseId))
  if (confirm) formData.append('confirm', 'true')
  return request.post<KnowledgeMapImportResponse>('/api/teacher/knowledge-map/import', formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  })
}

export function saveKnowledgeGraph(courseId: Identifier, graphData: KnowledgeGraphSavePayload) {
  return request.post('/api/teacher/knowledge-map/save', {
    course_id: courseId,
    ...graphData
  })
}

export function exportKnowledgeMap(courseId: Identifier, format = 'xlsx') {
  return request.get('/api/teacher/knowledge-map/export', {
    params: { course_id: courseId, format },
    responseType: 'blob'
  })
}

export function publishKnowledgeMap(courseId: Identifier) {
  return request.post('/api/teacher/knowledge-map/publish', {
    course_id: courseId
  })
}

export function buildKnowledgeRagIndex(courseId: Identifier) {
  return request.post('/api/teacher/knowledge-map/build-rag-index', {
    course_id: courseId
  })
}

export function getKnowledgeMapTemplate() {
  return request.get('/api/teacher/knowledge-map/template', {
    responseType: 'blob'
  })
}

export function getResources(params: QueryParams) {
  return request.get('/api/teacher/resources', { params })
}

export function getResourceDetail(resourceId: Identifier) {
  return request.get(`/api/teacher/resources/${resourceId}`)
}

export function createResource(data: Record<string, unknown> | FormData) {
  return request.post('/api/teacher/resources/create', data)
}

export interface ResourceUploadPayload {
  courseId: Identifier
  title: string
  resourceType: string
  file: File
  description?: string
  pointIds?: Identifier[]
}

export interface ResourceUploadOptions {
  onProgress?: (event: AxiosProgressEvent) => void
}

export function uploadResource(file: File, onProgress?: (event: AxiosProgressEvent) => void) {
  const formData = new FormData()
  formData.append('file', file)
  return request.post('/api/teacher/resources/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress: onProgress
  })
}

/**
 * 创建带课程和知识点上下文的文件资源。
 *
 * :param payload: 上传表单数据。
 * :param options: 上传进度回调。
 * :returns: 创建后的资源摘要。
 */
export function uploadCourseResource(
  payload: ResourceUploadPayload,
  options: ResourceUploadOptions = {}
): Promise<Record<string, unknown>> {
  const formData = new FormData()
  formData.append('course_id', String(payload.courseId))
  formData.append('title', payload.title)
  formData.append('type', payload.resourceType)
  formData.append('file', payload.file)
  formData.append('description', payload.description ?? '')
  payload.pointIds?.forEach(pointId => {
    formData.append('knowledge_point_ids', String(pointId))
  })
  return request.post<Record<string, unknown>>('/api/teacher/resources/create', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress: options.onProgress
  })
}

export function updateResource(resourceId: Identifier, data: Record<string, unknown> | FormData) {
  return request.put(`/api/teacher/resources/${resourceId}`, data)
}

export function deleteResource(resourceId: Identifier) {
  return request.delete(`/api/teacher/resources/${resourceId}/delete`)
}

export function linkResourceToKnowledge(resourceId: Identifier, knowledgePointId: Identifier) {
  return request.post(`/api/teacher/resources/${resourceId}/link-knowledge`, {
    knowledge_point_id: knowledgePointId
  })
}

/**
 * 获取课程 GraphRAG 索引状态。
 *
 * :param courseId: 课程 ID。
 * :returns: 课程 RAG 状态。
 */
export function getTeacherCourseRagStatus(courseId: Identifier): Promise<TeacherCourseRagStatus> {
  return request.get<TeacherCourseRagStatus>(`/api/teacher/courses/${courseId}/rag-status`)
}

/**
 * 触发课程 GraphRAG 索引后台重建。
 *
 * :param courseId: 课程 ID。
 * :returns: 重建调度后的课程 RAG 状态。
 */
export function rebuildTeacherCourseRagIndex(courseId: Identifier): Promise<TeacherCourseRagStatus> {
  return request.post<TeacherCourseRagStatus>(`/api/teacher/courses/${courseId}/rag-rebuild`)
}
