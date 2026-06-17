/**
 * AI 长任务 WebSocket 状态机。
 *
 * :Project: adaptive-edu
 * :File: useAIStreamTask.ts
 * :Author: Qintsg
 * :Date: 2026-06-17
 */
import { onUnmounted, ref, type Ref } from 'vue'

import { createAIStreamTaskSocket } from '@/api/student/ai'
import type { AgentStatus } from '@/api/student/agent'
import { normalizeAIMeta, type AIMeta } from '@/components/common/aiMetaModels'

type UnknownRecord = Record<string, unknown>

export type AIStreamTaskType = 'learning_package' | 'path_planning' | 'profile_analysis' | 'feedback_report'

export interface AIStreamTaskEvent {
  stage: string
  status: AgentStatus
  percent: number
  message: string
}

export interface AIStreamTaskErrorPayload {
  type: 'error'
  message: string
  code?: number
  error_code?: string
  error?: unknown
}

export interface AIStreamTaskRunOptions<TResult> {
  fallback?: (params: UnknownRecord, config?: { signal?: AbortSignal }) => Promise<TResult>
  onStage?: (event: AIStreamTaskEvent) => void
  onProgress?: (event: AIStreamTaskEvent) => void
  onChunk?: (chunk: string) => void
  timeoutMs?: number
}

export interface AIStreamTaskRunPayload<TResult> {
  params?: UnknownRecord
  taskType: AIStreamTaskType
  options?: AIStreamTaskRunOptions<TResult>
}

export interface UseAIStreamTaskReturn {
  cancelTask: (reason?: string) => void
  error: Ref<AIStreamTaskErrorPayload | null>
  events: Ref<AIStreamTaskEvent[]>
  isRunning: Ref<boolean>
  lastResult: Ref<unknown>
  mode: Ref<'idle' | 'websocket' | 'http_fallback' | 'cancelled' | 'error'>
  progress: Ref<number>
  runTask: <TResult>(payload: AIStreamTaskRunPayload<TResult>) => Promise<TResult>
  stageText: Ref<string>
  taskId: Ref<number | null>
}

const DEFAULT_TIMEOUT_MS = 120000

function normalizeText(value: unknown): string {
  if (value === null || value === undefined) return ''
  return String(value).trim()
}

function normalizeRecord(value: unknown): UnknownRecord {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
    ? value as UnknownRecord
    : {}
}

function normalizeEvent(payload: UnknownRecord): AIStreamTaskEvent {
  const rawStatus = normalizeText(payload.status)
  const status: AgentStatus = ['pending', 'running', 'completed', 'failed', 'cancelled', 'warning'].includes(rawStatus)
    ? rawStatus as AgentStatus
    : 'running'
  return {
    stage: normalizeText(payload.stage) || 'task',
    status,
    percent: Math.max(0, Math.min(100, Number(payload.percent) || 0)),
    message: normalizeText(payload.message) || 'AI 任务处理中'
  }
}

function normalizeErrorPayload(payload: UnknownRecord): AIStreamTaskErrorPayload {
  const code = Number(payload.code)
  return {
    type: 'error',
    message: normalizeText(payload.message) || 'AI 任务暂时无法完成，请稍后重试。',
    code: Number.isFinite(code) ? code : undefined,
    error_code: normalizeText(payload.error_code) || undefined,
    error: payload.error
  }
}

function normalizeTaskId(value: unknown): number | null {
  const taskId = Number(value)
  return Number.isFinite(taskId) && taskId > 0 ? taskId : null
}

function isStructuredBusinessError(payload: AIStreamTaskErrorPayload): boolean {
  return Boolean(payload.error_code || payload.code || payload.error)
}

/**
 * 给 HTTP fallback 结果补充前端可见的通道降级标识。
 *
 * :param result: 原任务结果。
 * :returns: 保留原字段的新结果。
 */
function attachHttpFallbackMeta<TResult>(result: TResult): TResult {
  if (!result || typeof result !== 'object' || Array.isArray(result)) {
    return result
  }
  const record = result as Record<string, unknown>
  const existingMeta = normalizeAIMeta(record.ai_meta ?? record.aiMeta)
  if (existingMeta?.degraded) {
    return result
  }
  const aiMeta: AIMeta = {
    degraded: true,
    degradeReason: 'http_fallback',
    sourceCount: existingMeta?.sourceCount ?? 0,
    generatedAt: existingMeta?.generatedAt || new Date().toISOString(),
    label: 'HTTP 保底'
  }
  return {
    ...record,
    ai_meta: aiMeta
  } as TResult
}

/**
 * 创建 AI 长任务状态机。
 *
 * :returns: 长任务状态与操作。
 */
export function useAIStreamTask(): UseAIStreamTaskReturn {
  const isRunning = ref(false)
  const stageText = ref('等待 AI 任务')
  const progress = ref(0)
  const events = ref<AIStreamTaskEvent[]>([])
  const error = ref<AIStreamTaskErrorPayload | null>(null)
  const lastResult = ref<unknown>(null)
  const mode = ref<'idle' | 'websocket' | 'http_fallback' | 'cancelled' | 'error'>('idle')
  const taskId = ref<number | null>(null)
  const activeSocket = ref<WebSocket | null>(null)
  const activeAbortController = ref<AbortController | null>(null)
  let timeoutHandle: ReturnType<typeof setTimeout> | null = null
  let manualCancelRequested = false

  function clearTimeoutHandle(): void {
    if (timeoutHandle) {
      clearTimeout(timeoutHandle)
      timeoutHandle = null
    }
  }

  function closeSocket(): void {
    const socket = activeSocket.value
    if (!socket) return
    try {
      socket.close()
    } catch {
      // 关闭失败不影响后续 fallback 或页面卸载。
    }
    activeSocket.value = null
  }

  function pushEvent(event: AIStreamTaskEvent, callback?: (event: AIStreamTaskEvent) => void): void {
    events.value.push(event)
    stageText.value = event.message
    progress.value = Math.max(progress.value, event.percent)
    callback?.(event)
  }

  async function runHttpFallback<TResult>(
    params: UnknownRecord,
    fallback?: AIStreamTaskRunOptions<TResult>['fallback']
  ): Promise<TResult> {
    if (!fallback) {
      throw new Error('AI 长任务 WebSocket 不可用，且当前任务未配置 HTTP 降级。')
    }
    const abortController = new AbortController()
    activeAbortController.value = abortController
    mode.value = 'http_fallback'
    stageText.value = '正在切换 HTTP 任务链路'
    try {
      const result = await fallback(params, { signal: abortController.signal })
      const normalizedResult = attachHttpFallbackMeta(result)
      lastResult.value = normalizedResult
      progress.value = 100
      return normalizedResult
    } finally {
      if (activeAbortController.value === abortController) {
        activeAbortController.value = null
      }
    }
  }

  function cancelTask(reason = '已取消 AI 任务'): void {
    manualCancelRequested = true
    stageText.value = normalizeText(reason) || '已取消 AI 任务'
    mode.value = 'cancelled'
    activeAbortController.value?.abort()
    activeAbortController.value = null
    closeSocket()
    clearTimeoutHandle()
    isRunning.value = false
  }

  async function runTask<TResult>({
    params = {},
    taskType,
    options = {}
  }: AIStreamTaskRunPayload<TResult>): Promise<TResult> {
    if (isRunning.value) {
      throw new Error('已有 AI 任务正在运行')
    }

    isRunning.value = true
    manualCancelRequested = false
    stageText.value = '正在连接 AI 任务通道'
    progress.value = 0
    events.value = []
    error.value = null
    lastResult.value = null
    taskId.value = null
    mode.value = 'websocket'
    closeSocket()

    let socket: WebSocket
    try {
      socket = createAIStreamTaskSocket()
    } catch {
      try {
        return await runHttpFallback(params, options.fallback)
      } finally {
        isRunning.value = false
      }
    }

    activeSocket.value = socket
    return new Promise<TResult>((resolve, reject) => {
      let settled = false
      let hasBusinessResponse = false
      let taskAccepted = false
      let fallbackInProgress = false

      const settle = (callback: () => void): void => {
        if (settled) return
        settled = true
        clearTimeoutHandle()
        if (activeSocket.value === socket) activeSocket.value = null
        isRunning.value = false
        callback()
      }

      const rejectWithError = (errorPayload: AIStreamTaskErrorPayload): void => {
        error.value = errorPayload
        mode.value = manualCancelRequested ? 'cancelled' : 'error'
        stageText.value = errorPayload.message
        settle(() => reject(errorPayload))
      }

      const fallbackOrReject = async (reason: unknown): Promise<void> => {
        if (settled || fallbackInProgress) return
        fallbackInProgress = true
        if (manualCancelRequested) {
          rejectWithError({ type: 'error', message: stageText.value || '已取消 AI 任务' })
          return
        }
        if (hasBusinessResponse || taskAccepted) {
          rejectWithError({ type: 'error', message: 'AI 任务连接中断，请稍后重试。', error: reason })
          return
        }
        try {
          if (activeSocket.value === socket) activeSocket.value = null
          try {
            socket.close()
          } catch {
            // 连接可能已关闭，继续进入 HTTP fallback。
          }
          const fallbackResult = await runHttpFallback(params, options.fallback)
          settle(() => resolve(fallbackResult))
        } catch (fallbackError) {
          rejectWithError({
            type: 'error',
            message: fallbackError instanceof Error ? fallbackError.message : 'AI 任务暂时无法完成，请稍后重试。',
            error: fallbackError || reason
          })
        }
      }

      timeoutHandle = setTimeout(() => {
        void fallbackOrReject(new Error('AI task timeout'))
      }, options.timeoutMs ?? DEFAULT_TIMEOUT_MS)

      socket.onopen = () => {
        try {
          socket.send(JSON.stringify({ task_type: taskType, params }))
        } catch (sendError) {
          void fallbackOrReject(sendError)
        }
      }

      socket.onmessage = (event: MessageEvent<string>) => {
        let payload: UnknownRecord
        try {
          payload = normalizeRecord(JSON.parse(event.data || '{}'))
        } catch {
          return
        }
        const eventType = normalizeText(payload.type)
        if (!eventType || eventType === 'ready') return
        taskId.value = normalizeTaskId(payload.task_id) ?? taskId.value
        if (eventType === 'start') {
          taskAccepted = Boolean(taskId.value)
          return
        }

        if (eventType === 'stage') {
          hasBusinessResponse = true
          pushEvent(normalizeEvent(payload), options.onStage)
          return
        }
        if (eventType === 'progress') {
          hasBusinessResponse = true
          pushEvent(normalizeEvent(payload), options.onProgress)
          return
        }
        if (eventType === 'chunk') {
          hasBusinessResponse = true
          options.onChunk?.(String(payload.content ?? ''))
          return
        }
        if (eventType === 'result') {
          hasBusinessResponse = true
          lastResult.value = payload.result
          return
        }
        if (eventType === 'done') {
          hasBusinessResponse = true
          const result = (payload.result ?? lastResult.value) as TResult
          lastResult.value = result
          progress.value = 100
          stageText.value = normalizeText(payload.message) || 'AI 任务已完成'
          settle(() => resolve(result))
          try {
            socket.close()
          } catch {
            // WebSocket 已关闭时无需额外处理。
          }
          return
        }
        if (eventType === 'error') {
          hasBusinessResponse = true
          const errorPayload = normalizeErrorPayload(payload)
          if (isStructuredBusinessError(errorPayload)) {
            rejectWithError(errorPayload)
            return
          }
          void fallbackOrReject(errorPayload)
        }
      }

      socket.onerror = (event) => {
        void fallbackOrReject(event)
      }

      socket.onclose = (event) => {
        if (settled) return
        void fallbackOrReject(event)
      }
    })
  }

  onUnmounted(() => {
    cancelTask('页面已离开，AI 任务已停止')
  })

  return {
    cancelTask,
    error,
    events,
    isRunning,
    lastResult,
    mode,
    progress,
    runTask,
    stageText,
    taskId
  }
}
