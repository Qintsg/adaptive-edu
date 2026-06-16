/**
 * 教师端资源页 RAG 索引状态管理。
 *
 * :Project: adaptive-edu
 * :File: useTeacherResourceRagStatus.ts
 * :Author: Qintsg
 * :Date: 2026-06-16
 */
import { onUnmounted, ref, type Ref } from 'vue'
import { extractApiErrorMessage } from '@/api'
import { appMessage } from '@/utils/feedback'
import {
  getTeacherCourseRagStatus,
  rebuildTeacherCourseRagIndex
} from '@/api/teacher/knowledge'
import {
  normalizeResourceRagStatusSummary,
  type ResourceRagStatusSummary
} from './resourceManageModels'

type CourseIdentifier = number | null

export interface UseTeacherResourceRagStatusOptions {
  ensureCourseId: () => Promise<CourseIdentifier>
}

export interface UseTeacherResourceRagStatusReturn {
  fetchRagStatus: (options?: { silent?: boolean }) => Promise<void>
  ragRebuilding: Ref<boolean>
  ragStatusLoading: Ref<boolean>
  ragStatusSummary: Ref<ResourceRagStatusSummary | null>
  rebuildRagIndex: () => Promise<void>
  refreshRagStatus: () => Promise<void>
}

const RAG_POLL_INTERVAL = 5000

export function useTeacherResourceRagStatus(
  options: UseTeacherResourceRagStatusOptions
): UseTeacherResourceRagStatusReturn {
  const ragStatusSummary = ref<ResourceRagStatusSummary | null>(null)
  const ragStatusLoading = ref(false)
  const ragRebuilding = ref(false)
  let ragPollTimer: number | undefined
  let activeRequestId = 0
  let activeRebuildRequestId = 0
  let activeCourseId: number | null = null

  const stopRagPolling = (): void => {
    if (ragPollTimer !== undefined) {
      window.clearInterval(ragPollTimer)
      ragPollTimer = undefined
    }
  }

  const startRagPolling = (): void => {
    if (ragPollTimer !== undefined) return
    ragPollTimer = window.setInterval(() => {
      void fetchRagStatus({ silent: true })
    }, RAG_POLL_INTERVAL)
  }

  const fetchRagStatus = async (fetchOptions: { silent?: boolean } = {}): Promise<void> => {
    const courseId = await options.ensureCourseId()
    if (!courseId) {
      activeRequestId += 1
      activeCourseId = null
      ragStatusSummary.value = null
      ragStatusLoading.value = false
      stopRagPolling()
      return
    }
    activeCourseId = courseId
    const requestId = activeRequestId + 1
    activeRequestId = requestId
    if (!fetchOptions.silent) ragStatusLoading.value = true
    try {
      const summary = normalizeResourceRagStatusSummary(await getTeacherCourseRagStatus(courseId))
      if (requestId !== activeRequestId || courseId !== activeCourseId) return
      ragStatusSummary.value = summary
      if (summary.isBuilding || summary.state === 'building') {
        startRagPolling()
      } else {
        stopRagPolling()
      }
    } catch (error) {
      console.error('获取 RAG 索引状态失败:', error)
      if (requestId === activeRequestId && courseId === activeCourseId && !fetchOptions.silent) {
        appMessage.error('RAG 索引状态暂时无法获取')
      }
    } finally {
      if (requestId === activeRequestId && courseId === activeCourseId && !fetchOptions.silent) {
        ragStatusLoading.value = false
      }
    }
  }

  const refreshRagStatus = async (): Promise<void> => {
    await fetchRagStatus()
  }

  const rebuildRagIndex = async (): Promise<void> => {
    const courseId = await options.ensureCourseId()
    if (!courseId) {
      appMessage.warning('请先选择课程')
      return
    }
    activeCourseId = courseId
    const requestId = activeRequestId + 1
    activeRequestId = requestId
    const rebuildRequestId = activeRebuildRequestId + 1
    activeRebuildRequestId = rebuildRequestId
    ragRebuilding.value = true
    try {
      const summary = normalizeResourceRagStatusSummary(await rebuildTeacherCourseRagIndex(courseId))
      if (requestId !== activeRequestId || courseId !== activeCourseId) return
      ragStatusSummary.value = summary
      appMessage.success('课程索引重建已开始')
      startRagPolling()
    } catch (error) {
      console.error('触发 RAG 索引重建失败:', error)
      if (requestId === activeRequestId && courseId === activeCourseId) {
        appMessage.error(extractApiErrorMessage(error) || '触发索引重建失败')
      }
    } finally {
      if (rebuildRequestId === activeRebuildRequestId) {
        ragRebuilding.value = false
      }
    }
  }

  onUnmounted(() => {
    stopRagPolling()
  })

  return {
    fetchRagStatus,
    ragRebuilding,
    ragStatusLoading,
    ragStatusSummary,
    rebuildRagIndex,
    refreshRagStatus
  }
}
