/**
 * 教师端资源管理页面状态机。
 *
 * :Project: adaptive-edu
 * :File: useTeacherResourceManage.ts
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import { computed, onMounted, reactive, ref, watch, type ComputedRef, type Ref } from 'vue'
import { useRoute } from 'vue-router'
import type { FormInst, FormRules, UploadFileInfo } from 'naive-ui'
import { appMessage, appDialog } from '@/utils/feedback'
import { useServerTable, type UseServerTableReturn } from '@/composables/useServerTable'
import {
  createResource,
  deleteResource as deleteResourceApi,
  getKnowledgePoints,
  getResourceDetail,
  getResources,
  updateResource
} from '@/api/teacher/knowledge'
import { useCourseStore } from '@/stores/course'
import {
  applyRagStatusToResources,
  buildDefaultResourceForm,
  formatTime,
  getAcceptTypes,
  getUploadTipText,
  type KnowledgePointOption,
  type ResourceForm,
  type ResourceRagStatusSummary,
  type ResourceRecord,
  type ResourceType,
  type ResourceUploadQueueItem,
  normalizeKnowledgePointListPayload,
  normalizeResourceListPayload,
  normalizeResourceRecord,
  resourceTypeOptions
} from './resourceManageModels'
import { useTeacherResourceRagStatus } from './useTeacherResourceRagStatus'
import { useTeacherResourceUploadQueue } from './useTeacherResourceUploadQueue'

type CourseIdentifier = number | null

type ResourceTableFilters = Record<string, string> & {
  titleKeyword: string
  resourceType: string
  pointId: string
}

export interface UseTeacherResourceManageReturn {
  beforeFileUpload: (uploadEvent: unknown) => boolean
  deleteResource: (resourceRecord: ResourceRecord) => Promise<void>
  editResource: (resourceRecord: ResourceRecord) => Promise<void>
  fileList: Ref<UploadFileInfo[]>
  formRef: Ref<FormInst | null>
  formRules: FormRules
  formatTime: (timeStr: string) => string
  getAcceptTypes: typeof getAcceptTypes
  getUploadTipText: typeof getUploadTipText
  handleFileChange: (uploadEvent: unknown) => void
  handleImportFile: (uploadEvent: unknown) => void
  handleResourcePageChange: () => void
  handleResourcePageSizeChange: () => void
  handleSearch: () => void
  refreshRagStatus: () => Promise<void>
  rebuildRagIndex: () => Promise<void>
  removeUploadQueueItem: (queueItem: ResourceUploadQueueItem) => void
  retryUploadQueueItem: (queueItem: ResourceUploadQueueItem) => Promise<void>
  importDialogVisible: Ref<boolean>
  importing: Ref<boolean>
  isEditingResource: Ref<boolean>
  isResourceDialogVisible: Ref<boolean>
  knowledgePointOptions: Ref<KnowledgePointOption[]>
  loading: Ref<boolean>
  pagination: UseServerTableReturn<ResourceRecord, ResourceTableFilters>['pagination']
  previewResource: (resourceRecord: ResourceRecord) => void
  ragRebuilding: Ref<boolean>
  ragStatusLoading: Ref<boolean>
  ragStatusSummary: Ref<ResourceRagStatusSummary | null>
  resetSearch: () => void
  resourceForm: ResourceForm
  resourceRecords: ComputedRef<ResourceRecord[]>
  resourceSearchForm: ResourceTableFilters
  resourceTable: UseServerTableReturn<ResourceRecord, ResourceTableFilters>
  resourceTypeOptions: typeof resourceTypeOptions
  uploadQueue: Ref<ResourceUploadQueueItem[]>
  uploadQueueFileList: Ref<UploadFileInfo[]>
  uploadQueueResourceType: Ref<ResourceType>
  uploadQueueSummary: ComputedRef<string>
  showCreateDialog: () => void
  showImportDialog: () => void
  submitForm: () => Promise<void>
  submitImport: () => Promise<void>
  submitting: Ref<boolean>
  totalResourceCount: ComputedRef<number>
}

export function useTeacherResourceManage(): UseTeacherResourceManageReturn {
  const route = useRoute()
  const courseStore = useCourseStore()
  const routeCourseId = computed(() => {
    const parsedCourseId = Number(route.params.courseId)
    return Number.isFinite(parsedCourseId) && parsedCourseId > 0 ? parsedCourseId : null
  })

  const loading = ref(false)
  const knowledgePointOptions = ref<KnowledgePointOption[]>([])
  const isResourceDialogVisible = ref(false)
  const isEditingResource = ref(false)
  const submitting = ref(false)
  const formRef = ref<FormInst | null>(null)
  const fileList = ref<UploadFileInfo[]>([])
  const resourceForm = reactive<ResourceForm>(buildDefaultResourceForm())
  const formRules: FormRules = {
    titleText: [{ required: true, message: '请输入资源名称', trigger: 'blur' }],
    resourceType: [{ required: true, message: '请选择资源类型', trigger: 'change' }],
    pointId: [{ required: true, message: '请选择关联知识点', trigger: 'change' }]
  }

  const resourceTable = useServerTable<ResourceRecord, ResourceTableFilters>({
    filters: { titleKeyword: '', resourceType: '', pointId: '' },
    async load(query, filters) {
      const courseId = await ensureCourseId()
      if (!courseId) {
        return { rows: [], total: 0 }
      }

      const resourceListPayload = normalizeResourceListPayload(await getResources({
        course_id: courseId,
        title: filters.titleKeyword,
        type: filters.resourceType,
        point_id: filters.pointId,
        page: query.page,
        page_size: query.pageSize
      }))

      return {
        rows: resourceListPayload.records,
        total: resourceListPayload.totalCount || resourceListPayload.records.length
      }
    }
  })

  const ensureCourseId = async (): Promise<CourseIdentifier> => {
    if (routeCourseId.value) return courseStore.ensureCourse(routeCourseId.value)
    if (courseStore.courseId) return courseStore.courseId

    const courseList = await courseStore.fetchCourses()
    return courseStore.courseId || courseList?.[0]?.course_id || courseList?.[0]?.id || null
  }

  const resetResourceForm = (): void => {
    Object.assign(resourceForm, buildDefaultResourceForm())
  }

  const resourceRagStatus = useTeacherResourceRagStatus({ ensureCourseId })

  const resourceRecords = computed(() => applyRagStatusToResources(
    resourceTable.rows.value,
    resourceRagStatus.ragStatusSummary.value
  ))

  const resourceUploadQueue = useTeacherResourceUploadQueue({
    ensureCourseId,
    fetchResources,
    fetchRagStatus: resourceRagStatus.fetchRagStatus
  })

  const uploadQueueSummary = computed(() => {
    return resourceUploadQueue.uploadQueueSummary.value
  })

  const beforeFileUpload = (uploadEvent: unknown): boolean => {
    return resourceUploadQueue.beforeFileUpload(uploadEvent, resourceForm.resourceType)
  }

  const refreshRagStatus = async (): Promise<void> => {
    await resourceRagStatus.refreshRagStatus()
  }

  const rebuildRagIndex = async (): Promise<void> => {
    await resourceRagStatus.rebuildRagIndex()
  }

  const handleSearch = (): void => {
    void resourceTable.resetAndRefresh()
  }

  const handleResourcePageSizeChange = (): void => {
    void resourceTable.refresh()
  }

  const handleResourcePageChange = (): void => {
    void resourceTable.refresh()
  }

  const resetSearch = (): void => {
    resourceTable.filters.titleKeyword = ''
    resourceTable.filters.resourceType = ''
    resourceTable.filters.pointId = ''
    handleSearch()
  }

  const showCreateDialog = (): void => {
    isEditingResource.value = false
    resetResourceForm()
    fileList.value = []
    isResourceDialogVisible.value = true
  }

  const editResource = async (resourceRecord: ResourceRecord): Promise<void> => {
    try {
      const resourceDetail = normalizeResourceRecord(
        await getResourceDetail(resourceRecord.resourceId)
      )

      isEditingResource.value = true
      Object.assign(resourceForm, {
        resourceId: resourceDetail.resourceId,
        titleText: resourceDetail.titleText,
        resourceType: resourceDetail.resourceTypeText,
        pointId: resourceDetail.pointId,
        linkUrl: resourceDetail.linkUrl,
        descriptionText: resourceDetail.descriptionText,
        fileObject: null
      })
      fileList.value = []
      isResourceDialogVisible.value = true
    } catch (error) {
      console.error('加载资源详情失败:', error)
      appMessage.error('加载资源详情失败，请稍后重试')
    }
  }

  const handleFileChange = (uploadEvent: unknown): void => {
    resourceForm.fileObject = resourceUploadQueue.pickUploadFile(uploadEvent)
  }

  const submitForm = async (): Promise<void> => {
    try {
      await formRef.value?.validate()
    } catch {
      return
    }

    submitting.value = true
    try {
      const courseId = await ensureCourseId()
      if (!courseId) {
        appMessage.warning('请先选择课程')
        return
      }

      const formData = new FormData()
      formData.append('title', resourceForm.titleText)
      formData.append('type', resourceForm.resourceType)
      formData.append('point_id', resourceForm.pointId)
      formData.append('description', resourceForm.descriptionText || '')
      formData.append('course_id', String(courseId))

      if (resourceForm.resourceType === 'link') {
        formData.append('url', resourceForm.linkUrl)
      } else if (resourceForm.fileObject) {
        formData.append('file', resourceForm.fileObject)
      }

      if (isEditingResource.value) {
        await updateResource(resourceForm.resourceId, formData)
        appMessage.success('更新成功')
      } else {
        await createResource(formData)
        appMessage.success('创建成功')
      }

      isResourceDialogVisible.value = false
      await fetchResources()
      await resourceRagStatus.fetchRagStatus({ silent: true })
    } catch (error) {
      console.error('提交失败:', error)
      appMessage.error('提交失败，请稍后重试')
    } finally {
      submitting.value = false
    }
  }

  const previewResource = (resourceRecord: ResourceRecord): void => {
    if (resourceRecord.previewUrl) {
      window.open(resourceRecord.previewUrl, '_blank')
    } else {
      appMessage.info('暂无预览链接')
    }
  }

  const deleteResource = async (resourceRecord: ResourceRecord): Promise<void> => {
    try {
      await appDialog.confirm('确定要删除该资源吗？', '提示', {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        type: 'warning'
      })

      await deleteResourceApi(resourceRecord.resourceId)
      appMessage.success('删除成功')
      await fetchResources()
      await resourceRagStatus.fetchRagStatus({ silent: true })
    } catch (error) {
      if (error !== 'cancel') {
        console.error('删除失败:', error)
      }
    }
  }

  const showImportDialog = (): void => {
    resourceUploadQueue.showImportDialog()
  }

  const handleImportFile = (uploadEvent: unknown): void => {
    resourceUploadQueue.handleImportFile(uploadEvent)
  }

  const submitImport = async (): Promise<void> => {
    await resourceUploadQueue.submitImport()
  }

  const retryUploadQueueItem = async (queueItem: ResourceUploadQueueItem): Promise<void> => {
    await resourceUploadQueue.retryUploadQueueItem(queueItem)
  }

  const removeUploadQueueItem = (queueItem: ResourceUploadQueueItem): void => {
    resourceUploadQueue.removeUploadQueueItem(queueItem)
  }

  async function fetchResources(): Promise<void> {
    loading.value = true
    try {
      await resourceTable.refresh()
    } catch (error) {
      console.error('获取资源列表失败:', error)
    } finally {
      loading.value = false
    }
  }

  const fetchKnowledgePoints = async (): Promise<void> => {
    try {
      const courseId = await ensureCourseId()
      if (!courseId) {
        knowledgePointOptions.value = []
        return
      }

      knowledgePointOptions.value = normalizeKnowledgePointListPayload(
        await getKnowledgePoints(courseId)
      )
    } catch (error) {
      console.error('获取知识点失败:', error)
    }
  }

  onMounted(() => {
    void fetchResources()
    void fetchKnowledgePoints()
    void resourceRagStatus.fetchRagStatus({ silent: true })
  })

  watch([() => courseStore.courseId, routeCourseId], async ([newCourseId, newRouteCourseId], [oldCourseId, oldRouteCourseId]) => {
    if (newRouteCourseId && newRouteCourseId !== oldRouteCourseId) {
      await courseStore.ensureCourse(newRouteCourseId)
    }
    if (newCourseId && newCourseId !== oldCourseId) {
      await fetchResources()
      await fetchKnowledgePoints()
      await resourceRagStatus.fetchRagStatus({ silent: true })
    }
  })

  return {
    beforeFileUpload,
    deleteResource,
    editResource,
    fileList,
    formRef,
    formRules,
    formatTime,
    getAcceptTypes,
    getUploadTipText,
    handleFileChange,
    handleImportFile,
    handleResourcePageChange,
    handleResourcePageSizeChange,
    handleSearch,
    refreshRagStatus,
    rebuildRagIndex,
    removeUploadQueueItem,
    retryUploadQueueItem,
    importDialogVisible: resourceUploadQueue.importDialogVisible,
    importing: resourceUploadQueue.importing,
    isEditingResource,
    isResourceDialogVisible,
    knowledgePointOptions,
    loading,
    pagination: resourceTable.pagination,
    previewResource,
    ragRebuilding: resourceRagStatus.ragRebuilding,
    ragStatusLoading: resourceRagStatus.ragStatusLoading,
    ragStatusSummary: resourceRagStatus.ragStatusSummary,
    resetSearch,
    resourceForm,
    resourceRecords,
    resourceSearchForm: resourceTable.filters,
    resourceTable,
    resourceTypeOptions,
    uploadQueue: resourceUploadQueue.uploadQueue,
    uploadQueueFileList: resourceUploadQueue.uploadQueueFileList,
    uploadQueueResourceType: resourceUploadQueue.uploadQueueResourceType,
    uploadQueueSummary,
    showCreateDialog,
    showImportDialog,
    submitForm,
    submitImport,
    submitting,
    totalResourceCount: computed(() => resourceTable.pagination.value.itemCount ?? resourceTable.rows.value.length)
  }
}
