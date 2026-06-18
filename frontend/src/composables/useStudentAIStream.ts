/**
 * 学生 AI 助手流式问答状态机。
 *
 * :Project: adaptive-edu
 * :File: useStudentAIStream.ts
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import { nextTick, onUnmounted, ref, type Ref } from 'vue'
import { createAssistantMessageId } from '@/views/student/ai-assistant/assistantTypes'
import { aiChat, createStudentAIChatSocket } from '@/api/student/ai'
import { normalizeAIMeta, type AIMeta } from '@/components/common/aiMetaModels'

const DEFAULT_STAGE_TEXT = '正在连接 AI 助手'
const HTTP_FALLBACK_STAGE_TEXT = '正在切换 HTTP 问答链路'
const FALLBACK_ERROR_TEXT = '抱歉，AI助手暂时无法回复，请稍后重试。'

type UnknownRecord = Record<string, unknown>

export interface StudentAIMessage {
  id?: string
  role: string
  content: string
  sources: unknown[]
  matchedPoint: unknown | null
  mode: string
  queryModes: unknown[]
  keyPoints: unknown[]
  aiMeta: AIMeta | null
  streamed: boolean
  status?: 'streaming' | 'done' | 'stopped' | 'error'
  createdAt?: number
  updatedAt?: number
  errorMessage?: string
}

export type StudentAIStreamPayload =
  | { type: 'stage'; message?: unknown }
  | { type: 'chunk'; content?: unknown }
  | {
    type: 'done'
    reply?: unknown
    answer?: unknown
    sources?: unknown
    matched_point?: unknown
    mode?: unknown
    query_modes?: unknown
    key_points?: unknown
    ai_meta?: unknown
    streamed?: unknown
  }
  | { type: 'error'; message?: unknown; error?: unknown; error_code?: unknown; code?: unknown }

export interface SendStreamMessageOptions {
  question: unknown
  payload?: UnknownRecord
  history?: unknown[]
  assistantMessage?: StudentAIMessage
  onDone?: (payload: StudentAIStreamPayload, message: StudentAIMessage) => void | Promise<void>
  onError?: (payload: { type: 'error'; message: string; error?: unknown; error_code?: unknown; code?: unknown }) => void
}

export interface UseStudentAIStreamOptions {
  messages?: Ref<StudentAIMessage[]>
  scrollToBottom?: () => void | Promise<void>
  inlineErrorFallback?: boolean
  httpFallback?: (payload: UnknownRecord, config?: { signal?: AbortSignal }) => Promise<UnknownRecord>
}

export interface UseStudentAIStreamReturn {
  closeSocket: () => void
  createAssistantMessage: () => StudentAIMessage
  createUserMessage: (content: string) => StudentAIMessage
  lastMode: Ref<string>
  loading: Ref<boolean>
  messages: Ref<StudentAIMessage[]>
  sendStreamMessage: (options: SendStreamMessageOptions) => Promise<StudentAIMessage | null>
  stopGeneration: (reason?: string) => StudentAIMessage | null
  stageText: Ref<string>
}

/**
 * 收敛任意文本。
 *
 * :param value: 待收敛值。
 * :returns: 去首尾空白后的文本。
 */
function normalizeText(value: unknown): string {
  if (value === null || value === undefined) return ''
  return String(value).trim()
}

/**
 * 保留流式 chunk 原始文本。
 *
 * :param value: chunk 值。
 * :returns: 文本。
 */
function normalizeChunkText(value: unknown): string {
  if (value === null || value === undefined) return ''
  return String(value)
}

/**
 * 判断值是否为普通对象。
 *
 * :param value: 待判断值。
 * :returns: 对象时返回 true。
 */
function isUnknownRecord(value: unknown): value is UnknownRecord {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

/**
 * 将未知 payload 收敛为对象。
 *
 * :param value: 待收敛值。
 * :returns: 对象 payload。
 */
function normalizeRecord(value: unknown): UnknownRecord {
  return isUnknownRecord(value) ? value : {}
}

/**
 * 判断 error payload 是否来自服务端业务错误。
 *
 * :param payload: 流式 payload。
 * :returns: 带错误码时返回 true。
 */
function isStructuredStreamError(payload: StudentAIStreamPayload): payload is Extract<StudentAIStreamPayload, { type: 'error' }> {
  return payload.type === 'error' && (
    normalizeText(payload.error_code) !== ''
    || normalizeText(payload.code) !== ''
    || isUnknownRecord(payload.error)
  )
}

/**
 * 创建默认助手消息。
 *
 * :returns: 助手消息模型。
 */
export function createAssistantMessage(): StudentAIMessage {
  const now = Date.now()
  return {
    id: createAssistantMessageId(),
    role: 'assistant',
    content: '',
    sources: [],
    matchedPoint: null,
    mode: '',
    queryModes: [],
    keyPoints: [],
    aiMeta: null,
    streamed: false,
    status: 'streaming',
    createdAt: now,
    updatedAt: now,
    errorMessage: ''
  }
}

/**
 * 创建默认用户消息。
 *
 * :param content: 用户输入。
 * :returns: 用户消息模型。
 */
export function createUserMessage(content: string): StudentAIMessage {
  const now = Date.now()
  return {
    id: createAssistantMessageId(),
    role: 'user',
    content: normalizeText(content),
    sources: [],
    matchedPoint: null,
    mode: '',
    queryModes: [],
    keyPoints: [],
    aiMeta: null,
    streamed: false,
    status: 'done',
    createdAt: now,
    updatedAt: now,
    errorMessage: ''
  }
}

/**
 * 收敛来源列表。
 *
 * :param value: 待收敛值。
 * :returns: 来源列表。
 */
function normalizeSourceList(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

/**
 * 判断助手消息是否已有实质回复。
 *
 * :param assistantMessage: 助手消息。
 * :returns: 有回复时返回 true。
 */
function hasMeaningfulReply(assistantMessage: StudentAIMessage): boolean {
  return normalizeText(assistantMessage.content) !== ''
}

/**
 * 解析 WebSocket 事件 payload。
 *
 * :param value: JSON 解析后的未知值。
 * :returns: 可处理的流式 payload，无法识别时返回 null。
 */
function normalizeStreamPayload(value: unknown): StudentAIStreamPayload | null {
  const payload = normalizeRecord(value)
  const payloadType = normalizeText(payload.type)
  if (payloadType === 'stage') return { type: 'stage', message: payload.message }
  if (payloadType === 'chunk') return { type: 'chunk', content: payload.content }
  if (payloadType === 'done') {
    return {
      type: 'done',
      reply: payload.reply,
      answer: payload.answer,
      sources: payload.sources,
      matched_point: payload.matched_point,
      mode: payload.mode,
      query_modes: payload.query_modes,
      key_points: payload.key_points,
      ai_meta: payload.ai_meta,
      streamed: payload.streamed
    }
  }
  if (payloadType === 'error') {
    return {
      type: 'error',
      message: payload.message,
      error: payload.error,
      error_code: payload.error_code,
      code: payload.code
    }
  }
  return null
}

/**
 * 学生端 AI WebSocket 流式问答状态机。
 *
 * :param options: 流式问答选项。
 * :returns: 状态机状态与操作。
 */
export function useStudentAIStream(options: UseStudentAIStreamOptions = {}): UseStudentAIStreamReturn {
  const messages = options.messages || ref<StudentAIMessage[]>([])
  const loading = ref(false)
  const stageText = ref(DEFAULT_STAGE_TEXT)
  const activeSocket = ref<WebSocket | null>(null)
  const activeAssistantMessage = ref<StudentAIMessage | null>(null)
  const activeHttpAbortController = ref<AbortController | null>(null)
  const lastMode = ref('graph_rag')
  let manualStopRequested = false
  let stopReasonText = '已停止生成'
  let completedNormally = false
  const shouldInlineErrorFallback = options.inlineErrorFallback !== false
  const httpFallback = options.httpFallback || aiChat

  const markMessageStopped = (assistantMessage: StudentAIMessage, message = '已停止生成'): void => {
    assistantMessage.status = 'stopped'
    assistantMessage.errorMessage = normalizeText(message) || '已停止生成'
    assistantMessage.streamed = Boolean(normalizeText(assistantMessage.content))
    assistantMessage.updatedAt = Date.now()
  }

  const applyErrorFallback = (assistantMessage: StudentAIMessage, message = FALLBACK_ERROR_TEXT): void => {
    assistantMessage.status = 'error'
    assistantMessage.errorMessage = normalizeText(message) || FALLBACK_ERROR_TEXT
    assistantMessage.updatedAt = Date.now()
    if (shouldInlineErrorFallback) {
      assistantMessage.content = normalizeText(message) || FALLBACK_ERROR_TEXT
    }
  }

  const applyFinalErrorFallback = (assistantMessage: StudentAIMessage, message = FALLBACK_ERROR_TEXT): void => {
    assistantMessage.status = 'error'
    assistantMessage.errorMessage = normalizeText(message) || FALLBACK_ERROR_TEXT
    assistantMessage.updatedAt = Date.now()
    assistantMessage.content = normalizeText(message) || FALLBACK_ERROR_TEXT
  }

  const applyChatResult = async (
    assistantMessage: StudentAIMessage,
    resultPayload: unknown,
    onDone?: SendStreamMessageOptions['onDone']
  ): Promise<void> => {
    const result = normalizeRecord(resultPayload)
    const streamPayload: StudentAIStreamPayload = {
      type: 'done',
      reply: normalizeText(result.reply ?? result.answer) || '暂无回复',
      sources: normalizeSourceList(result.sources),
      matched_point: result.matched_point || null,
      mode: normalizeText(result.mode) || 'llm_fallback',
      query_modes: normalizeSourceList(result.query_modes),
      key_points: normalizeSourceList(result.key_points),
      ai_meta: result.ai_meta,
      streamed: false
    }
    assistantMessage.content = normalizeText(streamPayload.reply)
    assistantMessage.sources = normalizeSourceList(streamPayload.sources)
    assistantMessage.matchedPoint = streamPayload.matched_point || null
    assistantMessage.mode = normalizeText(streamPayload.mode) || 'llm_fallback'
    assistantMessage.queryModes = normalizeSourceList(streamPayload.query_modes)
    assistantMessage.keyPoints = normalizeSourceList(streamPayload.key_points)
    assistantMessage.aiMeta = normalizeAIMeta(streamPayload.ai_meta)
    assistantMessage.streamed = false
    assistantMessage.status = 'done'
    assistantMessage.errorMessage = ''
    assistantMessage.updatedAt = Date.now()
    lastMode.value = assistantMessage.mode
    try {
      if (onDone) await onDone(streamPayload, assistantMessage)
    } catch (callbackError) {
      console.error('AI 助手 HTTP 完成回调失败:', callbackError)
    }
  }

  const runHttpFallback = async ({
    questionText,
    payload,
    history,
    assistantMessage,
    onDone
  }: {
    questionText: string
    payload: UnknownRecord
    history: unknown[]
    assistantMessage: StudentAIMessage
    onDone?: SendStreamMessageOptions['onDone']
  }): Promise<boolean> => {
    if (!httpFallback || hasMeaningfulReply(assistantMessage) || manualStopRequested) return false
    const abortController = new AbortController()
    activeHttpAbortController.value = abortController
    stageText.value = HTTP_FALLBACK_STAGE_TEXT
    try {
      const resultPayload = await httpFallback({
        ...payload,
        question: questionText,
        message: questionText,
        history
      }, {
        signal: abortController.signal
      })
      if (manualStopRequested) {
        return false
      }
      await applyChatResult(assistantMessage, resultPayload, onDone)
      return true
    } catch (error) {
      if (manualStopRequested || abortController.signal.aborted) {
        return false
      }
      throw error
    } finally {
      if (activeHttpAbortController.value === abortController) {
        activeHttpAbortController.value = null
      }
    }
  }

  const scrollToBottom = async (): Promise<void> => {
    await nextTick()
    if (options.scrollToBottom) {
      await options.scrollToBottom()
    }
  }

  const closeSocket = (): void => {
    if (!activeSocket.value) return
    try {
      activeSocket.value.close()
    } catch {
      // 关闭失败不影响页面卸载。
    }
    activeSocket.value = null
  }

  /**
   * 停止当前生成并尽量保留已收到的回复。
   *
   * :param reason: 停止提示。
   * :returns: 当前助手消息。
   */
  const stopGeneration = (reason = '已停止生成'): StudentAIMessage | null => {
    manualStopRequested = true
    stopReasonText = normalizeText(reason) || '已停止生成'
    const assistantMessage = activeAssistantMessage.value
    if (assistantMessage) {
      markMessageStopped(assistantMessage, stopReasonText)
      activeAssistantMessage.value = assistantMessage
    }
    stageText.value = stopReasonText
    if (activeHttpAbortController.value) {
      activeHttpAbortController.value.abort()
      activeHttpAbortController.value = null
    }
    closeSocket()
    loading.value = false
    return assistantMessage
  }

  const sendStreamMessage = async ({
    question,
    payload = {},
    history = [],
    assistantMessage = createAssistantMessage(),
    onDone,
    onError
  }: SendStreamMessageOptions): Promise<StudentAIMessage | null> => {
    const questionText = normalizeText(question)
    if (!questionText || loading.value) return null

    manualStopRequested = false
    stopReasonText = '已停止生成'
    completedNormally = false
    activeAssistantMessage.value = assistantMessage
    activeHttpAbortController.value = null
    closeSocket()
    loading.value = true
    stageText.value = DEFAULT_STAGE_TEXT
    assistantMessage.status = 'streaming'
    assistantMessage.errorMessage = ''
    assistantMessage.updatedAt = Date.now()

    let socket: WebSocket
    try {
      socket = createStudentAIChatSocket()
    } catch (error) {
      try {
        await runHttpFallback({ questionText, payload, history, assistantMessage, onDone })
      } catch (fallbackError) {
        applyFinalErrorFallback(assistantMessage)
        if (onError) {
          onError({
            type: 'error',
            message: assistantMessage.content,
            error: fallbackError || error
          })
        }
      }
      loading.value = false
      await scrollToBottom()
      return assistantMessage
    }

    activeSocket.value = socket
    let settled = false
    let receivedChunk = false
    let handlingTransportFailure = false

    return new Promise((resolve) => {
      const finish = async (): Promise<void> => {
        if (settled) return
        settled = true
        loading.value = false
        if (activeSocket.value === socket) activeSocket.value = null
        if (activeHttpAbortController.value) {
          activeHttpAbortController.value = null
        }
        activeAssistantMessage.value = null
        await scrollToBottom()
        resolve(assistantMessage)
      }

      const finishWithStop = async (): Promise<void> => {
        markMessageStopped(assistantMessage, stopReasonText)
        assistantMessage.status = 'stopped'
        assistantMessage.updatedAt = Date.now()
        await finish()
      }

      const finishWithTransportFallback = async (
        fallbackMessage = FALLBACK_ERROR_TEXT,
        error: unknown = null
      ): Promise<void> => {
        if (settled || handlingTransportFailure) return
        handlingTransportFailure = true
        if (manualStopRequested) {
          await finishWithStop()
          return
        }
        try {
          if (activeSocket.value === socket) activeSocket.value = null
          try {
            socket.close()
          } catch {
            // WebSocket 已处于关闭态时无需额外处理。
          }
          if (!receivedChunk && !hasMeaningfulReply(assistantMessage)) {
            try {
              await runHttpFallback({ questionText, payload, history, assistantMessage, onDone })
            } catch (fallbackError) {
              applyFinalErrorFallback(assistantMessage, fallbackMessage)
              if (onError) {
                onError({
                  type: 'error',
                  message: assistantMessage.content,
                  error: fallbackError || error
                })
              }
            }
          } else if (receivedChunk) {
            markMessageStopped(assistantMessage, '连接已中断，已保留部分内容')
          } else if (!hasMeaningfulReply(assistantMessage)) {
            applyErrorFallback(assistantMessage, fallbackMessage)
            if (onError) onError({ type: 'error', message: assistantMessage.content || fallbackMessage, error })
          }
        } finally {
          await finish()
        }
      }

      socket.onopen = async () => {
        if (manualStopRequested) {
          try {
            socket.close()
          } catch {
            // 生成已被手动停止时无需额外处理。
          }
          return
        }
        try {
          socket.send(JSON.stringify({
            ...payload,
            question: questionText,
            message: questionText,
            history
          }))
        } catch (error) {
          await finishWithTransportFallback(FALLBACK_ERROR_TEXT, error)
        }
      }

      socket.onmessage = async (event: MessageEvent<string>) => {
        let streamPayload: StudentAIStreamPayload | null = null
        try {
          streamPayload = normalizeStreamPayload(JSON.parse(event.data || '{}'))
        } catch {
          return
        }

        if (!streamPayload) return
        if (manualStopRequested && streamPayload.type !== 'done') {
          return
        }

        if (streamPayload.type === 'stage') {
          stageText.value = normalizeText(streamPayload.message) || DEFAULT_STAGE_TEXT
          return
        }

        if (streamPayload.type === 'chunk') {
          const chunkText = normalizeChunkText(streamPayload.content)
          if (!chunkText) return
          receivedChunk = true
          assistantMessage.content += chunkText
          await scrollToBottom()
          return
        }

        if (streamPayload.type === 'done') {
          if (manualStopRequested) {
            await finishWithStop()
            return
          }
          const finalReply = normalizeText(streamPayload.reply)
          if (finalReply && finalReply !== normalizeText(assistantMessage.content)) {
            assistantMessage.content = finalReply
          }
          assistantMessage.sources = normalizeSourceList(streamPayload.sources)
          assistantMessage.matchedPoint = streamPayload.matched_point || null
          assistantMessage.mode = normalizeText(streamPayload.mode) || 'graph_rag'
          assistantMessage.queryModes = normalizeSourceList(streamPayload.query_modes)
          assistantMessage.keyPoints = normalizeSourceList(streamPayload.key_points)
          assistantMessage.aiMeta = normalizeAIMeta(streamPayload.ai_meta)
          assistantMessage.streamed = Boolean(streamPayload.streamed)
          lastMode.value = assistantMessage.mode
          try {
            if (onDone) await onDone(streamPayload, assistantMessage)
          } catch (callbackError) {
            console.error('AI 助手完成回调失败:', callbackError)
          } finally {
            completedNormally = true
            try {
              socket.close()
            } catch {
              // WebSocket 已处于关闭态时无需额外处理。
            }
          }
          await finish()
          return
        }

        if (isStructuredStreamError(streamPayload)) {
          const errorMessage = normalizeText(streamPayload.message) || FALLBACK_ERROR_TEXT
          applyFinalErrorFallback(assistantMessage, errorMessage)
          if (onError) {
            onError({
              type: 'error',
              message: errorMessage,
              error: streamPayload.error,
              error_code: streamPayload.error_code,
              code: streamPayload.code
            })
          }
          await finish()
          return
        }

        await finishWithTransportFallback(FALLBACK_ERROR_TEXT, streamPayload)
      }

      socket.onerror = async (event) => {
        if (manualStopRequested) {
          await finishWithStop()
          return
        }
        await finishWithTransportFallback(FALLBACK_ERROR_TEXT, event)
      }

      socket.onclose = async (event) => {
        if (settled || handlingTransportFailure || completedNormally) return
        if (manualStopRequested) {
          await finishWithStop()
          return
        }
        if (!receivedChunk && !hasMeaningfulReply(assistantMessage)) {
          await finishWithTransportFallback(normalizeText(event?.reason) || FALLBACK_ERROR_TEXT, event)
          return
        }
        if (receivedChunk) {
          markMessageStopped(assistantMessage, '连接已中断，已保留部分内容')
        }
        await finish()
      }
    })
  }

  onUnmounted(() => {
    stopGeneration('页面已离开，生成已停止')
  })

  return {
    closeSocket,
    createAssistantMessage,
    createUserMessage,
    lastMode,
    loading,
    messages,
    sendStreamMessage,
    stopGeneration,
    stageText
  }
}
