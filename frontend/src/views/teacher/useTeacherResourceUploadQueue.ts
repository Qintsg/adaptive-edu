/**
 * 教师端资源页多文件上传队列。
 *
 * :Project: adaptive-edu
 * :File: useTeacherResourceUploadQueue.ts
 * :Author: Qintsg
 * :Date: 2026-06-16
 */
import { computed, ref, type ComputedRef, type Ref } from 'vue'
import type { UploadFileInfo } from 'naive-ui'
import { extractApiErrorMessage } from '@/api'
import { appMessage } from '@/utils/feedback'
import { uploadCourseResource } from '@/api/teacher/knowledge'
import {
  buildUploadQueueItem,
  fileSizeLimits,
  getAcceptTypes,
  updateUploadQueueItemStatus,
  type ResourceForm,
  type ResourceType,
  type ResourceUploadQueueItem
} from './resourceManageModels'

type CourseIdentifier = number | null

interface UploadEventPayload {
  file?: UploadFileInfo | File | { file?: File | null; raw?: File | null }
  fileList?: Array<UploadFileInfo | File | { file?: File | null; raw?: File | null }>
  raw?: File | null
}

export interface UseTeacherResourceUploadQueueOptions {
  ensureCourseId: () => Promise<CourseIdentifier>
  fetchResources: () => Promise<void>
  fetchRagStatus: (options?: { silent?: boolean }) => Promise<void>
}

export interface UseTeacherResourceUploadQueueReturn {
  beforeFileUpload: (uploadEvent: unknown, resourceType: ResourceForm['resourceType']) => boolean
  handleImportFile: (uploadEvent: unknown) => void
  importing: Ref<boolean>
  importDialogVisible: Ref<boolean>
  pickUploadFile: (uploadEvent: unknown) => File | null
  removeUploadQueueItem: (queueItem: ResourceUploadQueueItem) => void
  retryUploadQueueItem: (queueItem: ResourceUploadQueueItem) => Promise<void>
  showImportDialog: () => void
  submitImport: () => Promise<void>
  uploadQueue: Ref<ResourceUploadQueueItem[]>
  uploadQueueFileList: Ref<UploadFileInfo[]>
  uploadQueueResourceType: Ref<ResourceType>
  uploadQueueSummary: ComputedRef<string>
}

const isUploadEventPayload = (uploadEvent: unknown): uploadEvent is UploadEventPayload => {
  return Boolean(uploadEvent) && typeof uploadEvent === 'object'
}

const isFile = (rawValue: unknown): rawValue is File => rawValue instanceof File

const validateFileForType = (file: File, resourceType: ResourceType): string => {
  const maxSize = fileSizeLimits[resourceType] || 50 * 1024 * 1024
  const extensionName = `.${file.name.split('.').pop()?.toLowerCase() ?? ''}`
  const acceptedExtensions = getAcceptTypes(resourceType)
    .split(',')
    .map(item => item.trim().toLowerCase())
    .filter(Boolean)

  if (file.size > maxSize) {
    const maxSizeMB = Math.round(maxSize / (1024 * 1024))
    return `文件大小不能超过 ${maxSizeMB}MB`
  }
  if (acceptedExtensions.length && !acceptedExtensions.includes(extensionName)) {
    return `文件类型不匹配，当前类型仅支持 ${acceptedExtensions.join('、')}`
  }
  return ''
}

export function useTeacherResourceUploadQueue(
  options: UseTeacherResourceUploadQueueOptions
): UseTeacherResourceUploadQueueReturn {
  const importDialogVisible = ref(false)
  const importing = ref(false)
  const uploadQueue = ref<ResourceUploadQueueItem[]>([])
  const uploadQueueFileList = ref<UploadFileInfo[]>([])
  const uploadQueueResourceType = ref<ResourceType>('document')

  const uploadQueueSummary = computed(() => {
    const totalCount = uploadQueue.value.length
    const successCount = uploadQueue.value.filter(item => item.status === 'success').length
    const failedCount = uploadQueue.value.filter(item => item.status === 'failed').length
    if (!totalCount) return '还没有选择文件'
    if (failedCount) return `${totalCount} 个文件，${successCount} 个完成，${failedCount} 个失败`
    return `${totalCount} 个文件，${successCount} 个完成`
  })

  const pickUploadFile = (uploadEvent: unknown): File | null => {
    const uploadFile = isUploadEventPayload(uploadEvent) && uploadEvent.file ? uploadEvent.file : uploadEvent
    if (isFile(uploadFile)) return uploadFile
    if (!isUploadEventPayload(uploadFile)) return null

    const fileValue = uploadFile.file ?? uploadFile.raw
    return isFile(fileValue) ? fileValue : null
  }

  const pickUploadFiles = (uploadEvent: unknown): File[] => {
    const fileMap = new Map<string, File>()
    const appendFile = (file: File | null): void => {
      if (!file) return
      fileMap.set(`${file.name}-${file.size}-${file.lastModified}`, file)
    }
    if (isUploadEventPayload(uploadEvent) && Array.isArray(uploadEvent.fileList)) {
      uploadEvent.fileList.forEach((uploadFile) => appendFile(pickUploadFile(uploadFile)))
    } else {
      appendFile(pickUploadFile(uploadEvent))
    }
    return [...fileMap.values()]
  }

  const beforeFileUpload = (uploadEvent: unknown, resourceType: ResourceForm['resourceType']): boolean => {
    const file = pickUploadFile(uploadEvent)
    if (!file) return false
    if (!resourceType || resourceType === 'link') return true
    const errorMessage = validateFileForType(file, resourceType)
    if (errorMessage) {
      appMessage.error(errorMessage)
      return false
    }
    return true
  }

  const showImportDialog = (): void => {
    uploadQueue.value = []
    uploadQueueFileList.value = []
    importDialogVisible.value = true
  }

  const handleImportFile = (uploadEvent: unknown): void => {
    const files = pickUploadFiles(uploadEvent)
    if (!files.length) return
    const nextQueue = new Map(uploadQueue.value.map(item => [item.queueId, item]))
    files.forEach((file) => {
      const errorMessage = validateFileForType(file, uploadQueueResourceType.value)
      if (errorMessage) {
        appMessage.warning(`${file.name}：${errorMessage}`)
        return
      }
      const queueItem = buildUploadQueueItem(file, uploadQueueResourceType.value, '')
      nextQueue.set(queueItem.queueId, queueItem)
    })
    uploadQueue.value = [...nextQueue.values()]
  }

  const replaceQueueItem = (
    queueId: string,
    updater: (item: ResourceUploadQueueItem) => ResourceUploadQueueItem
  ): void => {
    uploadQueue.value = uploadQueue.value.map(item => item.queueId === queueId ? updater(item) : item)
  }

  const uploadQueueItem = async (
    queueItem: ResourceUploadQueueItem,
    courseId: number
  ): Promise<boolean> => {
    if (!queueItem.pointId) {
      replaceQueueItem(queueItem.queueId, item => updateUploadQueueItemStatus(item, 'failed', 0, '请选择关联知识点'))
      return false
    }
    replaceQueueItem(queueItem.queueId, item => updateUploadQueueItemStatus(item, 'uploading', 0))
    try {
      await uploadCourseResource({
        courseId,
        title: queueItem.titleText || queueItem.fileName,
        resourceType: queueItem.resourceType,
        file: queueItem.file,
        description: queueItem.descriptionText,
        pointIds: [queueItem.pointId]
      }, {
        onProgress(event) {
          const total = event.total || queueItem.file.size || 1
          const percent = total ? (event.loaded / total) * 100 : 0
          replaceQueueItem(queueItem.queueId, item => updateUploadQueueItemStatus(item, 'uploading', percent))
        }
      })
      replaceQueueItem(queueItem.queueId, item => updateUploadQueueItemStatus(item, 'success', 100))
      return true
    } catch (error) {
      const message = extractApiErrorMessage(error) || '上传失败'
      replaceQueueItem(queueItem.queueId, item => updateUploadQueueItemStatus(item, 'failed', item.progressPercent, message))
      return false
    }
  }

  const submitImport = async (): Promise<void> => {
    if (!uploadQueue.value.length) {
      appMessage.warning('请选择要上传的资源文件')
      return
    }

    importing.value = true
    try {
      const courseId = await options.ensureCourseId()
      if (!courseId) {
        appMessage.warning('请先选择课程')
        return
      }

      let successCount = 0
      for (const queueItem of uploadQueue.value.filter(item => item.status !== 'success')) {
        const currentItem = uploadQueue.value.find(item => item.queueId === queueItem.queueId)
        if (currentItem && await uploadQueueItem(currentItem, Number(courseId))) {
          successCount += 1
        }
      }
      if (successCount) {
        appMessage.success(`已上传 ${successCount} 个资源`)
        await options.fetchResources()
        await options.fetchRagStatus({ silent: true })
      }
      if (uploadQueue.value.every(item => item.status === 'success')) {
        importDialogVisible.value = false
      }
    } finally {
      importing.value = false
    }
  }

  const retryUploadQueueItem = async (queueItem: ResourceUploadQueueItem): Promise<void> => {
    const courseId = await options.ensureCourseId()
    if (!courseId) {
      appMessage.warning('请先选择课程')
      return
    }
    importing.value = true
    try {
      const uploaded = await uploadQueueItem(queueItem, Number(courseId))
      if (uploaded) {
        appMessage.success(`${queueItem.fileName} 上传完成`)
        await options.fetchResources()
        await options.fetchRagStatus({ silent: true })
      }
    } finally {
      importing.value = false
    }
  }

  const removeUploadQueueItem = (queueItem: ResourceUploadQueueItem): void => {
    uploadQueue.value = uploadQueue.value.filter(item => item.queueId !== queueItem.queueId)
  }

  return {
    beforeFileUpload,
    handleImportFile,
    importing,
    importDialogVisible,
    pickUploadFile,
    removeUploadQueueItem,
    retryUploadQueueItem,
    showImportDialog,
    submitImport,
    uploadQueue,
    uploadQueueFileList,
    uploadQueueResourceType,
    uploadQueueSummary
  }
}
