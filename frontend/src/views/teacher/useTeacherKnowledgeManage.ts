/**
 * 教师端知识图谱管理页面状态机。
 *
 * :Project: adaptive-edu
 * :File: useTeacherKnowledgeManage.ts
 * :Author: Qintsg
 * :Date: 2026-06-16
 */
import { computed, reactive, ref, watch, type ComputedRef, type Ref } from 'vue'
import { useRoute } from 'vue-router'
import type { FormInst, FormRules, PaginationProps, UploadFileInfo } from 'naive-ui'

import {
  buildKnowledgeGraphPayload,
  buildKnowledgePointForm,
  buildKnowledgeRelationForm,
  buildKnowledgeRelationRows,
  buildKnowledgeStatistics,
  buildKnowledgeTableRows,
  formatImpactSummary,
  hasPrerequisiteCycle,
  normalizeKnowledgeImpactSummary,
  normalizeKnowledgePointListPayload,
  normalizeKnowledgeRelationListPayload,
  relationTypeOptions,
  type KnowledgeGraphPayload,
  type KnowledgeGraphTableRow,
  type KnowledgeImpactSummary,
  type KnowledgeImportPreview,
  type KnowledgePointForm,
  type KnowledgePointRecord,
  type KnowledgeRelationForm,
  type KnowledgeRelationRecord,
  type KnowledgeRelationTableRow,
  type KnowledgeStatistics
} from './knowledgeManageModels'
import { useTeacherKnowledgeImportFlow } from './useTeacherKnowledgeImportFlow'
import { useCourseStore } from '@/stores/course'
import { appDialog, appMessage } from '@/utils/feedback'
import {
  buildKnowledgeRagIndex,
  createKnowledgePoint,
  createKnowledgeRelation,
  deleteKnowledgePoint,
  deleteKnowledgeRelation,
  exportKnowledgeMap,
  getKnowledgeMapTemplate,
  getKnowledgePointDetail,
  getKnowledgePoints,
  getKnowledgeRelations,
  updateKnowledgeRelation,
  updateKnowledgePoint
} from '@/api/teacher/knowledge'
import { asRecord, normalizeIdentifier, normalizeText, type Identifier } from './teacherViewUtils'

export type KnowledgeManageViewMode = 'table' | 'graph'

interface KnowledgeTableFilters {
  keyword: string
  chapter: string | null
}

interface KnowledgePaginationState {
  page: number
  pageSize: number
}

export interface KnowledgePointSelectOption {
  label: string
  value: string
}

export interface UseTeacherKnowledgeManageReturn {
  addPoint: () => void
  addRelation: () => void
  buildRagIndex: () => Promise<void>
  bulkDeletePoints: () => Promise<void>
  chapterSelectOptions: ComputedRef<Array<{ label: string; value: string }>>
  closeImportDialog: () => void
  closePointDialog: () => void
  closeRelationDialog: () => void
  confirmImport: () => Promise<void>
  currentCourseId: ComputedRef<Identifier | null>
  currentCourseName: ComputedRef<string>
  deletePoint: (pointRecord: KnowledgeGraphTableRow) => Promise<void>
  deleteRelation: (relationRecord: KnowledgeRelationTableRow) => Promise<void>
  editPoint: (pointRecord: KnowledgeGraphTableRow) => void
  editRelation: (relationRecord: KnowledgeRelationTableRow) => void
  exportGraph: () => Promise<void>
  fileList: Ref<UploadFileInfo[]>
  graphData: ComputedRef<KnowledgeGraphPayload>
  graphLoading: Ref<boolean>
  handleGraphNodeClick: (payload: unknown) => void
  handleImportFile: (uploadEvent: unknown) => void
  importDialogVisible: Ref<boolean>
  importFile: Ref<File | null>
  importPreview: Ref<KnowledgeImportPreview | null>
  importSubmitting: Ref<boolean>
  indexBuilding: Ref<boolean>
  knowledgePointRows: ComputedRef<KnowledgeGraphTableRow[]>
  knowledgeRelationRows: ComputedRef<KnowledgeRelationTableRow[]>
  knowledgeStatistics: ComputedRef<KnowledgeStatistics>
  loadAll: () => Promise<void>
  loadError: Ref<unknown>
  loading: Ref<boolean>
  openImportDialog: () => void
  pointForm: KnowledgePointForm
  pointFormRef: Ref<FormInst | null>
  pointFormRules: FormRules
  pointPagination: ComputedRef<PaginationProps>
  pointSelectOptions: ComputedRef<KnowledgePointSelectOption[]>
  pointTableRows: ComputedRef<KnowledgeGraphTableRow[]>
  pointDialogVisible: Ref<boolean>
  pointSelection: Ref<Array<string | number>>
  previewImport: () => Promise<void>
  relationForm: KnowledgeRelationForm
  relationFormRef: Ref<FormInst | null>
  relationFormRules: FormRules
  relationPagination: ComputedRef<PaginationProps>
  relationTableRows: ComputedRef<KnowledgeRelationTableRow[]>
  relationTypeOptions: typeof relationTypeOptions
  relationDialogVisible: Ref<boolean>
  selectedPoint: Ref<KnowledgeGraphTableRow | null>
  selectedRelation: Ref<KnowledgeRelationTableRow | null>
  submitPointForm: () => Promise<void>
  submitRelationForm: () => Promise<void>
  tableFilters: KnowledgeTableFilters
  templateDownloading: Ref<boolean>
  updatePointPage: (pageNumber: number) => void
  updatePointPageSize: (pageSize: number) => void
  updateRelationPage: (pageNumber: number) => void
  updateRelationPageSize: (pageSize: number) => void
  viewMode: Ref<KnowledgeManageViewMode>
  downloadTemplate: () => Promise<void>
}

const pointTypeDefault = 'knowledge'

const pointFormRules: FormRules = {
  pointName: [{ required: true, message: '请输入知识点名称', trigger: 'blur' }],
  chapterText: [{ required: true, message: '请输入章节', trigger: 'blur' }]
}

const relationFormRules: FormRules = {
  fromPointId: [{ required: true, message: '请选择起点知识点', trigger: 'change' }],
  toPointId: [{ required: true, message: '请选择终点知识点', trigger: 'change' }],
  relationTypeText: [{ required: true, message: '请选择关系类型', trigger: 'change' }]
}

function buildEmptyImpactSummary(): KnowledgeImpactSummary {
  return {
    questionCount: 0,
    resourceCount: 0,
    pathNodeCount: 0,
    prerequisiteRelationCount: 0,
    dependentRelationCount: 0,
    masteryCount: 0
  }
}

function mergeImpactSummaries(summaries: KnowledgeImpactSummary[]): KnowledgeImpactSummary {
  return summaries.reduce((merged, summary) => ({
    questionCount: merged.questionCount + summary.questionCount,
    resourceCount: merged.resourceCount + summary.resourceCount,
    pathNodeCount: merged.pathNodeCount + summary.pathNodeCount,
    prerequisiteRelationCount: merged.prerequisiteRelationCount + summary.prerequisiteRelationCount,
    dependentRelationCount: merged.dependentRelationCount + summary.dependentRelationCount,
    masteryCount: merged.masteryCount + summary.masteryCount
  }), buildEmptyImpactSummary())
}

function paginateRows<Row>(rows: Row[], pagination: KnowledgePaginationState): Row[] {
  const startIndex = (pagination.page - 1) * pagination.pageSize
  return rows.slice(startIndex, startIndex + pagination.pageSize)
}

export function useTeacherKnowledgeManage(): UseTeacherKnowledgeManageReturn {
  const route = useRoute()
  const courseStore = useCourseStore()

  const currentCourseId = computed<Identifier | null>(() => {
    const routeCourseId = normalizeIdentifier(route.params.courseId)
    return routeCourseId ?? courseStore.courseId
  })
  const currentCourseName = computed(() => normalizeText(courseStore.courseName) || '课程知识图谱')

  const loading = ref(false)
  const graphLoading = ref(false)
  const loadError = ref<unknown>(null)
  const indexBuilding = ref(false)
  const templateDownloading = ref(false)
  const viewMode = ref<KnowledgeManageViewMode>('table')
  const pointDialogVisible = ref(false)
  const relationDialogVisible = ref(false)
  const selectedPoint = ref<KnowledgeGraphTableRow | null>(null)
  const selectedRelation = ref<KnowledgeRelationTableRow | null>(null)
  const pointSelection = ref<Array<string | number>>([])
  const pointFormRef = ref<FormInst | null>(null)
  const relationFormRef = ref<FormInst | null>(null)
  const pointForm = reactive<KnowledgePointForm>(buildKnowledgePointForm())
  const relationForm = reactive<KnowledgeRelationForm>(buildKnowledgeRelationForm())
  const tableFilters = reactive<KnowledgeTableFilters>({
    keyword: '',
    chapter: null
  })
  const pointPaginationState = reactive<KnowledgePaginationState>({ page: 1, pageSize: 10 })
  const relationPaginationState = reactive<KnowledgePaginationState>({ page: 1, pageSize: 8 })
  const knowledgePoints = ref<KnowledgePointRecord[]>([])
  const knowledgeRelations = ref<KnowledgeRelationRecord[]>([])

  const knowledgePointRows = computed(() => buildKnowledgeTableRows(knowledgePoints.value, knowledgeRelations.value))
  const knowledgeRelationRows = computed(() => buildKnowledgeRelationRows(knowledgeRelations.value))

  const filteredPointRows = computed(() => {
    const keyword = normalizeText(tableFilters.keyword).toLowerCase()
    return knowledgePointRows.value.filter((point) => {
      const keywordMatched = !keyword
        || [point.pointName, point.descriptionText, point.chapterText, point.tagsText].join(' ').toLowerCase().includes(keyword)
      const chapterMatched = !tableFilters.chapter || point.chapterText === tableFilters.chapter
      return keywordMatched && chapterMatched
    })
  })

  const filteredRelationRows = computed(() => {
    const keyword = normalizeText(tableFilters.keyword).toLowerCase()
    return knowledgeRelationRows.value.filter((relation) => {
      if (!keyword) return true
      return [relation.fromPointName, relation.toPointName, relation.relationLabel].join(' ').toLowerCase().includes(keyword)
    })
  })

  const pointTableRows = computed(() => paginateRows(filteredPointRows.value, pointPaginationState))
  const relationTableRows = computed(() => paginateRows(filteredRelationRows.value, relationPaginationState))

  const chapterSelectOptions = computed(() => {
    const chapters = new Set(knowledgePoints.value.map((point) => point.chapterText).filter(Boolean))
    return [...chapters]
      .sort((leftChapter, rightChapter) => leftChapter.localeCompare(rightChapter, 'zh-Hans-CN'))
      .map((chapter) => ({ label: chapter, value: chapter }))
  })

  const pointSelectOptions = computed(() => knowledgePointRows.value.map((point) => ({
    label: point.pointName,
    value: point.pointId
  })))

  const knowledgeStatistics = computed(() => buildKnowledgeStatistics(knowledgePoints.value, knowledgeRelations.value))
  const graphData = computed(() => buildKnowledgeGraphPayload(knowledgePoints.value, knowledgeRelations.value))

  const pointPagination = computed<PaginationProps>(() => ({
    page: pointPaginationState.page,
    pageSize: pointPaginationState.pageSize,
    itemCount: filteredPointRows.value.length,
    pageSizes: [10, 20, 50],
    showSizePicker: true,
    prefix: ({ itemCount }) => `共 ${itemCount} 个知识点`,
    onUpdatePage: updatePointPage,
    onUpdatePageSize: updatePointPageSize
  }))

  const relationPagination = computed<PaginationProps>(() => ({
    page: relationPaginationState.page,
    pageSize: relationPaginationState.pageSize,
    itemCount: filteredRelationRows.value.length,
    pageSizes: [8, 16, 32],
    showSizePicker: true,
    prefix: ({ itemCount }) => `共 ${itemCount} 条关系`,
    onUpdatePage: updateRelationPage,
    onUpdatePageSize: updateRelationPageSize
  }))

  async function ensureCourseId(): Promise<Identifier | null> {
    if (currentCourseId.value !== null) {
      const ensuredCourseId = await courseStore.ensureCourse(currentCourseId.value)
      return ensuredCourseId ?? currentCourseId.value
    }
    await courseStore.fetchCourses()
    return courseStore.courseId
  }

  const importFlow = useTeacherKnowledgeImportFlow({
    ensureCourseId,
    reloadGraph: loadAll
  })

  async function loadAll(): Promise<void> {
    const courseId = await ensureCourseId()
    if (courseId === null) {
      knowledgePoints.value = []
      knowledgeRelations.value = []
      loadError.value = null
      return
    }

    loading.value = true
    graphLoading.value = true
    loadError.value = null
    try {
      const [pointPayload, relationPayload] = await Promise.all([
        getKnowledgePoints(courseId),
        getKnowledgeRelations(courseId)
      ])
      knowledgePoints.value = normalizeKnowledgePointListPayload(pointPayload)
      knowledgeRelations.value = normalizeKnowledgeRelationListPayload(relationPayload)
      pointSelection.value = []
      clampPagination()
    } catch (error) {
      knowledgePoints.value = []
      knowledgeRelations.value = []
      loadError.value = error
      console.error('加载知识图谱失败:', error)
      appMessage.error('加载知识图谱失败')
    } finally {
      loading.value = false
      graphLoading.value = false
    }
  }

  function clampPagination(): void {
    const pointPageCount = Math.max(1, Math.ceil(filteredPointRows.value.length / pointPaginationState.pageSize))
    const relationPageCount = Math.max(1, Math.ceil(filteredRelationRows.value.length / relationPaginationState.pageSize))
    pointPaginationState.page = Math.min(pointPaginationState.page, pointPageCount)
    relationPaginationState.page = Math.min(relationPaginationState.page, relationPageCount)
  }

  function updatePointPage(pageNumber: number): void {
    pointPaginationState.page = pageNumber
  }

  function updatePointPageSize(pageSize: number): void {
    pointPaginationState.pageSize = pageSize
    pointPaginationState.page = 1
  }

  function updateRelationPage(pageNumber: number): void {
    relationPaginationState.page = pageNumber
  }

  function updateRelationPageSize(pageSize: number): void {
    relationPaginationState.pageSize = pageSize
    relationPaginationState.page = 1
  }

  function resetPointForm(): void {
    Object.assign(pointForm, buildKnowledgePointForm())
  }

  function resetRelationForm(): void {
    Object.assign(relationForm, buildKnowledgeRelationForm())
  }

  function addPoint(): void {
    selectedPoint.value = null
    resetPointForm()
    pointForm.pointTypeText = pointTypeDefault
    pointDialogVisible.value = true
  }

  function editPoint(pointRecord: KnowledgeGraphTableRow): void {
    selectedPoint.value = pointRecord
    Object.assign(pointForm, {
      pointName: pointRecord.pointName,
      chapterText: pointRecord.chapterText,
      descriptionText: pointRecord.descriptionText,
      pointTypeText: pointRecord.pointTypeText,
      levelText: pointRecord.levelText,
      tagsText: pointRecord.tagsText,
      cognitiveDimensionText: pointRecord.cognitiveDimensionText,
      categoryText: pointRecord.categoryText,
      teachingGoalText: pointRecord.teachingGoalText
    })
    pointDialogVisible.value = true
  }

  function closePointDialog(): void {
    pointDialogVisible.value = false
    selectedPoint.value = null
    resetPointForm()
  }

  function addRelation(): void {
    selectedRelation.value = null
    resetRelationForm()
    relationDialogVisible.value = true
  }

  function editRelation(relationRecord: KnowledgeRelationTableRow): void {
    selectedRelation.value = relationRecord
    Object.assign(relationForm, {
      fromPointId: relationRecord.fromPointId,
      toPointId: relationRecord.toPointId,
      relationTypeText: relationRecord.relationTypeText
    })
    relationDialogVisible.value = true
  }

  function closeRelationDialog(): void {
    relationDialogVisible.value = false
    selectedRelation.value = null
    resetRelationForm()
  }

  async function submitPointForm(): Promise<void> {
    try {
      await pointFormRef.value?.validate()
    } catch {
      return
    }
    const courseId = await ensureCourseId()
    if (courseId === null) {
      appMessage.warning('请先选择课程')
      return
    }
    const payload = {
      point_name: pointForm.pointName,
      chapter: pointForm.chapterText,
      description: pointForm.descriptionText,
      point_type: pointForm.pointTypeText || pointTypeDefault,
      level: Number(pointForm.levelText) || 1,
      tags: pointForm.tagsText,
      cognitive_dimension: pointForm.cognitiveDimensionText,
      category: pointForm.categoryText,
      teaching_goal: pointForm.teachingGoalText
    }

    try {
      if (selectedPoint.value) {
        await updateKnowledgePoint(selectedPoint.value.pointId, payload)
        appMessage.success('知识点已更新')
      } else {
        await createKnowledgePoint({ course_id: courseId, ...payload })
        appMessage.success('知识点已创建')
      }
      closePointDialog()
      await loadAll()
    } catch (error) {
      console.error('保存知识点失败:', error)
      appMessage.error('保存知识点失败')
    }
  }

  async function submitRelationForm(): Promise<void> {
    try {
      await relationFormRef.value?.validate()
    } catch {
      return
    }
    const courseId = await ensureCourseId()
    if (courseId === null) {
      appMessage.warning('请先选择课程')
      return
    }
    if (relationForm.fromPointId === relationForm.toPointId) {
      appMessage.warning('关系起点和终点不能相同')
      return
    }
    if (
      relationForm.relationTypeText === 'prerequisite'
      && hasPrerequisiteCycle(
        knowledgeRelations.value,
        relationForm.fromPointId,
        relationForm.toPointId,
        selectedRelation.value?.relationId ?? ''
      )
    ) {
      appMessage.warning('先修关系不能形成环路')
      return
    }

    try {
      const editingRelation = selectedRelation.value
      const relationPayload = {
        course_id: courseId,
        from_point_id: relationForm.fromPointId,
        to_point_id: relationForm.toPointId,
        relation_type: relationForm.relationTypeText
      }
      if (editingRelation) {
        await updateKnowledgeRelation(editingRelation.relationId, relationPayload)
      } else {
        await createKnowledgeRelation(relationPayload)
      }
      appMessage.success('关系已保存')
      closeRelationDialog()
      await loadAll()
    } catch (error) {
      console.error('保存关系失败:', error)
      appMessage.error('保存关系失败')
    }
  }

  async function fetchPointImpactSummary(pointId: string): Promise<KnowledgeImpactSummary> {
    const detailPayload = await getKnowledgePointDetail(pointId)
    return normalizeKnowledgeImpactSummary(asRecord(detailPayload).impact_summary)
  }

  async function deletePoint(pointRecord: KnowledgeGraphTableRow): Promise<void> {
    try {
      const impactSummary = await fetchPointImpactSummary(pointRecord.pointId)
      await appDialog.confirm(
        `确定删除知识点“${pointRecord.pointName}”吗？将影响：${formatImpactSummary(impactSummary)}。`,
        '删除知识点',
        { confirmButtonText: '删除' }
      )
      await deleteKnowledgePoint(pointRecord.pointId)
      appMessage.success('知识点已删除')
      await loadAll()
    } catch (error) {
      if (error !== 'cancel' && error !== 'close') {
        console.error('删除知识点失败:', error)
        appMessage.error('删除知识点失败')
      }
    }
  }

  async function bulkDeletePoints(): Promise<void> {
    const selectedIds = new Set(pointSelection.value.map(String))
    const selectedRows = knowledgePointRows.value.filter((point) => selectedIds.has(point.pointId))
    if (!selectedRows.length) {
      appMessage.warning('请先勾选知识点')
      return
    }
    try {
      const impactSummaries = await Promise.all(selectedRows.map((point) => fetchPointImpactSummary(point.pointId)))
      const mergedImpact = mergeImpactSummaries(impactSummaries)
      await appDialog.confirm(
        `确定删除 ${selectedRows.length} 个知识点吗？合计影响：${formatImpactSummary(mergedImpact)}。`,
        '批量删除知识点',
        { confirmButtonText: '批量删除' }
      )
      for (const point of selectedRows) {
        await deleteKnowledgePoint(point.pointId)
      }
      appMessage.success('知识点已批量删除')
      await loadAll()
    } catch (error) {
      if (error !== 'cancel' && error !== 'close') {
        console.error('批量删除知识点失败:', error)
        appMessage.error('批量删除知识点失败')
      }
    }
  }

  async function deleteRelation(relationRecord: KnowledgeRelationTableRow): Promise<void> {
    try {
      await appDialog.confirm(
        `确定删除“${relationRecord.fromPointName} → ${relationRecord.toPointName}”这条关系吗？`,
        '删除关系',
        { confirmButtonText: '删除' }
      )
      await deleteKnowledgeRelation(relationRecord.relationId)
      appMessage.success('关系已删除')
      await loadAll()
    } catch (error) {
      if (error !== 'cancel' && error !== 'close') {
        console.error('删除关系失败:', error)
        appMessage.error('删除关系失败')
      }
    }
  }

  async function buildRagIndex(): Promise<void> {
    const courseId = await ensureCourseId()
    if (courseId === null) {
      appMessage.warning('请先选择课程')
      return
    }
    indexBuilding.value = true
    try {
      const result = asRecord(await buildKnowledgeRagIndex(courseId))
      const indexPaths = Array.isArray(result.index_paths) ? result.index_paths : []
      appMessage.success(`GraphRAG 索引已更新${indexPaths.length ? `（${indexPaths.length} 个文件）` : ''}`)
    } catch (error) {
      console.error('构建 GraphRAG 索引失败:', error)
      appMessage.error('构建 GraphRAG 索引失败')
    } finally {
      indexBuilding.value = false
    }
  }

  async function exportGraph(): Promise<void> {
    const courseId = await ensureCourseId()
    if (courseId === null) {
      appMessage.warning('请先选择课程')
      return
    }
    try {
      const blob = await exportKnowledgeMap(courseId, 'json') as Blob
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `knowledge_map_${courseId}.json`
      anchor.click()
      URL.revokeObjectURL(url)
    } catch (error) {
      console.error('导出知识图谱失败:', error)
      appMessage.error('导出知识图谱失败')
    }
  }

  async function downloadTemplate(): Promise<void> {
    templateDownloading.value = true
    try {
      const blob = await getKnowledgeMapTemplate() as Blob
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = 'knowledge_map_template.json'
      anchor.click()
      URL.revokeObjectURL(url)
    } catch (error) {
      console.error('下载模板失败:', error)
      appMessage.error('下载模板失败')
    } finally {
      templateDownloading.value = false
    }
  }

  function handleGraphNodeClick(payload: unknown): void {
    const node = asRecord(payload)
    const pointId = normalizeText(node.pointId ?? node.point_id ?? node.id)
    const matchedPoint = knowledgePointRows.value.find((point) => point.pointId === pointId)
    if (matchedPoint) editPoint(matchedPoint)
  }

  watch(() => [tableFilters.keyword, tableFilters.chapter], () => {
    pointPaginationState.page = 1
    relationPaginationState.page = 1
  })

  watch(currentCourseId, () => {
    void loadAll()
  }, { immediate: true })

  return {
    addPoint,
    addRelation,
    buildRagIndex,
    bulkDeletePoints,
    chapterSelectOptions,
    closeImportDialog: importFlow.closeImportDialog,
    closePointDialog,
    closeRelationDialog,
    confirmImport: importFlow.confirmImport,
    currentCourseId,
    currentCourseName,
    deletePoint,
    deleteRelation,
    editPoint,
    editRelation,
    exportGraph,
    fileList: importFlow.fileList,
    graphData,
    graphLoading,
    handleGraphNodeClick,
    handleImportFile: importFlow.handleImportFile,
    importDialogVisible: importFlow.importDialogVisible,
    importFile: importFlow.importFile,
    importPreview: importFlow.importPreview,
    importSubmitting: importFlow.importSubmitting,
    indexBuilding,
    knowledgePointRows,
    knowledgeRelationRows,
    knowledgeStatistics,
    loadAll,
    loadError,
    loading,
    openImportDialog: importFlow.openImportDialog,
    pointForm,
    pointFormRef,
    pointFormRules,
    pointPagination,
    pointSelectOptions,
    pointTableRows,
    pointDialogVisible,
    pointSelection,
    previewImport: importFlow.previewImport,
    relationForm,
    relationFormRef,
    relationFormRules,
    relationPagination,
    relationTableRows,
    relationTypeOptions,
    relationDialogVisible,
    selectedPoint,
    selectedRelation,
    submitPointForm,
    submitRelationForm,
    tableFilters,
    templateDownloading,
    updatePointPage,
    updatePointPageSize,
    updateRelationPage,
    updateRelationPageSize,
    viewMode,
    downloadTemplate
  }
}
