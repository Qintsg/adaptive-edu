/**
 * 教师端知识图谱导入流程状态机。
 *
 * :Project: adaptive-edu
 * :File: useTeacherKnowledgeImportFlow.ts
 * :Author: Qintsg
 * :Date: 2026-06-16
 */
import { ref, type Ref } from 'vue'
import type { UploadFileInfo } from 'naive-ui'

import { importKnowledgeMap } from '@/api/teacher/knowledge'
import { appDialog, appMessage } from '@/utils/feedback'
import { normalizeKnowledgeImportResponse, type KnowledgeImportPreview } from './knowledgeManageModels'
import { asRecord, type Identifier } from './teacherViewUtils'

interface KnowledgeImportFlowOptions {
  ensureCourseId: () => Promise<Identifier | null>
  reloadGraph: () => Promise<void>
}

export interface UseTeacherKnowledgeImportFlowReturn {
  closeImportDialog: () => void
  confirmImport: () => Promise<void>
  fileList: Ref<UploadFileInfo[]>
  handleImportFile: (uploadEvent: unknown) => void
  importDialogVisible: Ref<boolean>
  importFile: Ref<File | null>
  importPreview: Ref<KnowledgeImportPreview | null>
  importSubmitting: Ref<boolean>
  openImportDialog: () => void
  previewImport: () => Promise<void>
}

const importFileExtensions = new Set(['json', 'csv', 'xlsx', 'xls'])

function isFile(rawValue: unknown): rawValue is File {
  return rawValue instanceof File
}

function extractUploadFile(uploadEvent: unknown): File | null {
  if (isFile(uploadEvent)) return uploadEvent
  const eventRecord = asRecord(uploadEvent)
  const uploadFileRecord = asRecord(eventRecord.file)
  const nestedFile = uploadFileRecord.file
  if (isFile(nestedFile)) return nestedFile
  const rawFile = eventRecord.file
  if (isFile(rawFile)) return rawFile
  return null
}

function hasAllowedImportExtension(file: File): boolean {
  const extensionName = file.name.split('.').pop()?.toLowerCase() ?? ''
  return importFileExtensions.has(extensionName)
}

export function useTeacherKnowledgeImportFlow(
  options: KnowledgeImportFlowOptions
): UseTeacherKnowledgeImportFlowReturn {
  const importDialogVisible = ref(false)
  const importSubmitting = ref(false)
  const importPreview = ref<KnowledgeImportPreview | null>(null)
  const importFile = ref<File | null>(null)
  const fileList = ref<UploadFileInfo[]>([])

  function openImportDialog(): void {
    importDialogVisible.value = true
    importPreview.value = null
    importFile.value = null
    fileList.value = []
  }

  function closeImportDialog(): void {
    importDialogVisible.value = false
    importPreview.value = null
    importFile.value = null
    fileList.value = []
  }

  function handleImportFile(uploadEvent: unknown): void {
    const eventRecord = asRecord(uploadEvent)
    const nextFileList = Array.isArray(eventRecord.fileList)
      ? eventRecord.fileList as UploadFileInfo[]
      : []
    fileList.value = nextFileList.slice(-1)
    const uploadFile = extractUploadFile(uploadEvent)
    if (!uploadFile) return
    if (!hasAllowedImportExtension(uploadFile)) {
      appMessage.warning('仅支持 JSON、CSV 或 Excel 文件')
      importFile.value = null
      fileList.value = []
      return
    }
    importFile.value = uploadFile
    importPreview.value = null
  }

  async function previewImport(): Promise<void> {
    const courseId = await options.ensureCourseId()
    if (courseId === null) {
      appMessage.warning('请先选择课程')
      return
    }
    if (!importFile.value) {
      appMessage.warning('请选择导入文件')
      return
    }
    importSubmitting.value = true
    try {
      const response = normalizeKnowledgeImportResponse(await importKnowledgeMap(courseId, importFile.value, false))
      importPreview.value = response.preview
      if (response.preview.rowErrors.length) {
        appMessage.warning('导入文件存在校验错误，请根据预览修正')
      } else {
        appMessage.success('导入预览已生成')
      }
    } catch (error) {
      console.error('生成导入预览失败:', error)
      appMessage.error('生成导入预览失败')
    } finally {
      importSubmitting.value = false
    }
  }

  async function confirmImport(): Promise<void> {
    const courseId = await options.ensureCourseId()
    if (courseId === null) {
      appMessage.warning('请先选择课程')
      return
    }
    if (!importFile.value) {
      appMessage.warning('请选择导入文件')
      return
    }
    if (!importPreview.value) {
      await previewImport()
      return
    }
    if (!importPreview.value.canConfirm) {
      appMessage.warning('当前导入预览还有错误，不能确认入库')
      return
    }

    importSubmitting.value = true
    try {
      await appDialog.confirm(
        `确认导入 ${importPreview.value.nodeCount} 个知识点、${importPreview.value.edgeCount} 条关系吗？`,
        '确认导入知识图谱'
      )
      const response = normalizeKnowledgeImportResponse(await importKnowledgeMap(courseId, importFile.value, true))
      if (response.confirm_required) {
        importPreview.value = response.preview
        appMessage.warning('导入仍需确认，请检查预览')
        return
      }
      appMessage.success('知识图谱导入成功')
      closeImportDialog()
      await options.reloadGraph()
    } catch (error) {
      if (error !== 'cancel' && error !== 'close') {
        console.error('导入知识图谱失败:', error)
        appMessage.error('导入知识图谱失败')
      }
    } finally {
      importSubmitting.value = false
    }
  }

  return {
    closeImportDialog,
    confirmImport,
    fileList,
    handleImportFile,
    importDialogVisible,
    importFile,
    importPreview,
    importSubmitting,
    openImportDialog,
    previewImport
  }
}
