/**
 * 学生端 AI 助手会话持久化。
 *
 * :Project: adaptive-edu
 * :File: useAIAssistantSessions.ts
 * :Author: Qintsg
 * :Date: 2026-06-14
 */
import { computed, onUnmounted, ref, watch, type ComputedRef, type Ref } from 'vue'

import {
  buildAssistantSessionStorageKey,
  buildAssistantSessionTitle,
  cloneAssistantPointSnapshot,
  cloneAssistantMessages,
  createAssistantMessageId,
  normalizeAssistantMessage,
  normalizeAssistantSessionStoragePayload,
  type AssistantPointSnapshot,
  type AssistantSessionMessage,
  type AssistantSessionRecord
} from './assistantTypes'

const MAX_SESSIONS = 50

export interface UseAIAssistantSessionsOptions {
  userId: Ref<number | string | null | undefined>
  courseId: Ref<number | string | null | undefined>
  storage?: Storage
}

export interface UseAIAssistantSessionsReturn {
  activeSession: ComputedRef<AssistantSessionRecord | null>
  activeSessionId: Ref<string>
  createNewSession: (initialPoint?: AssistantPointSnapshot | null) => AssistantSessionRecord
  isReady: Ref<boolean>
  messages: Ref<AssistantSessionMessage[]>
  sessions: Ref<AssistantSessionRecord[]>
  persistNow: () => void
  refreshActiveSessionTitle: () => void
  selectSession: (sessionId: string) => boolean
  updateActiveSessionMetadata: (patch: Partial<Pick<AssistantSessionRecord, 'lastMode' | 'selectedPoint' | 'title'>>) => void
}

/**
 * 构造默认会话。
 *
 * :param initialPoint: 初始知识点。
 * :returns: 会话记录。
 */
function createDefaultSession(initialPoint: AssistantPointSnapshot | null = null): AssistantSessionRecord {
  const now = Date.now()
  return {
    id: createAssistantMessageId(),
    title: buildAssistantSessionTitle([], initialPoint),
    createdAt: now,
    updatedAt: now,
    lastMode: '',
    selectedPoint: cloneAssistantPointSnapshot(initialPoint),
    messages: []
  }
}

/**
 * 规整并补全加载后的会话。
 *
 * :param session: 待处理会话。
 * :returns: 补全后的会话。
 */
function settleLoadedSession(session: AssistantSessionRecord): AssistantSessionRecord {
  const now = Date.now()
  const normalizedMessages = cloneAssistantMessages(
    session.messages.map(message => {
      const normalizedMessage = normalizeAssistantMessage(message, message.role === 'user' ? 'user' : 'assistant')
      if (!normalizedMessage) {
        return null
      }

      const shouldMarkStopped = normalizedMessage.role === 'assistant' && normalizedMessage.status === 'streaming'
      return shouldMarkStopped
        ? {
            ...normalizedMessage,
            status: 'stopped',
            errorMessage: normalizedMessage.errorMessage || '页面已刷新，生成已停止',
            updatedAt: now
          }
        : normalizedMessage
    }).filter((item): item is AssistantSessionMessage => item !== null)
  )

  return {
    ...session,
    title: session.title || buildAssistantSessionTitle(normalizedMessages, session.selectedPoint),
    messages: normalizedMessages,
    updatedAt: normalizedMessages.length
      ? Math.max(session.updatedAt, normalizedMessages[normalizedMessages.length - 1]?.updatedAt || now)
      : session.updatedAt
  }
}

/**
 * 安排一次节流后的持久化。
 *
 * :param timerRef: 定时器引用。
 * :param task: 待执行任务。
 * :returns: 无返回值。
 */
function scheduleTask(timerRef: Ref<number | null>, task: () => void): void {
  if (timerRef.value !== null) {
    window.clearTimeout(timerRef.value)
  }
  timerRef.value = window.setTimeout(() => {
    timerRef.value = null
    task()
  }, 120)
}

/**
 * 学生端 AI 助手会话持久化。
 *
 * :param options: 用户和课程身份。
 * :returns: 会话状态与操作。
 */
export function useAIAssistantSessions(options: UseAIAssistantSessionsOptions): UseAIAssistantSessionsReturn {
  const storage = options.storage ?? (typeof window === 'undefined' ? undefined : window.localStorage)
  const messages = ref<AssistantSessionMessage[]>([])
  const sessions = ref<AssistantSessionRecord[]>([])
  const activeSessionId = ref('')
  const isReady = ref(false)
  const persistTimer = ref<number | null>(null)

  const storageKey = computed(() => buildAssistantSessionStorageKey(options.userId.value, options.courseId.value))
  const activeSession = computed<AssistantSessionRecord | null>(() => {
    return sessions.value.find(session => session.id === activeSessionId.value) || null
  })

  /**
   * 将当前会话状态写回 localStorage。
   *
   * :returns: 无返回值。
   */
  function persistNow(): void {
    if (!storage || !storageKey.value || !sessions.value.length) return
    const payload = {
      activeSessionId: activeSessionId.value,
      sessions: sessions.value
    }
    storage.setItem(storageKey.value, JSON.stringify(payload))
  }

  /**
   * 将当前活跃会话的标题与元信息同步回内存。
   *
   * :param patch: 待合并的字段。
   * :returns: 无返回值。
   */
  function updateActiveSessionMetadata(patch: Partial<Pick<AssistantSessionRecord, 'lastMode' | 'selectedPoint' | 'title'>>): void {
    const session = activeSession.value
    if (!session) return

    if (patch.title !== undefined) {
      session.title = patch.title || buildAssistantSessionTitle(session.messages, session.selectedPoint)
    } else if (!session.title || session.title === '新对话') {
      session.title = buildAssistantSessionTitle(session.messages, patch.selectedPoint ?? session.selectedPoint)
    }

    if (patch.lastMode !== undefined) {
      session.lastMode = patch.lastMode
    }
    if (patch.selectedPoint !== undefined) {
      session.selectedPoint = cloneAssistantPointSnapshot(patch.selectedPoint)
      if (!patch.title) {
        session.title = buildAssistantSessionTitle(session.messages, session.selectedPoint)
      }
    }
    session.updatedAt = Date.now()
  }

  /**
   * 从当前消息更新会话标题。
   *
   * :returns: 无返回值。
   */
  function refreshActiveSessionTitle(): void {
    updateActiveSessionMetadata({
      title: buildAssistantSessionTitle(messages.value, activeSession.value?.selectedPoint ?? null)
    })
  }

  /**
   * 重置并创建一个新的会话。
   *
   * :param initialPoint: 初始知识点。
   * :returns: 新会话。
   */
  function createNewSession(initialPoint: AssistantPointSnapshot | null = null): AssistantSessionRecord {
    const session = createDefaultSession(initialPoint)
    sessions.value = [session, ...sessions.value.filter(item => item.id !== session.id)].slice(0, MAX_SESSIONS)
    activeSessionId.value = session.id
    messages.value = session.messages
    scheduleTask(persistTimer, persistNow)
    return session
  }

  /**
   * 激活指定会话。
   *
   * :param sessionId: 会话 ID。
   * :returns: 是否切换成功。
   */
  function selectSession(sessionId: string): boolean {
    const normalizedSessionId = String(sessionId || '').trim()
    if (!normalizedSessionId) return false

    const sessionIndex = sessions.value.findIndex(session => session.id === normalizedSessionId)
    if (sessionIndex === -1) return false

    const [session] = sessions.value.splice(sessionIndex, 1)
    session.updatedAt = Date.now()
    sessions.value = [session, ...sessions.value].slice(0, MAX_SESSIONS)
    activeSessionId.value = session.id
    messages.value = session.messages
    scheduleTask(persistTimer, persistNow)
    return true
  }

  /**
   * 根据当前身份恢复会话。
   *
   * :returns: 无返回值。
   */
  function loadSessions(): void {
    const fallbackSession = createDefaultSession()
    if (!storage || !storageKey.value) {
      sessions.value = [fallbackSession]
      activeSessionId.value = fallbackSession.id
      messages.value = fallbackSession.messages
      isReady.value = true
      return
    }

    try {
      const rawStorage = storage.getItem(storageKey.value)
      const normalizedPayload = rawStorage ? normalizeAssistantSessionStoragePayload(JSON.parse(rawStorage)) : null
      const normalizedSessions = (normalizedPayload?.sessions || [fallbackSession])
        .map(session => settleLoadedSession(session))
        .filter((session): session is AssistantSessionRecord => session !== null)

      sessions.value = normalizedSessions.length ? normalizedSessions.slice(0, MAX_SESSIONS) : [fallbackSession]
      const requestedSessionId = normalizedPayload?.activeSessionId || sessions.value[0].id
      const matchedSession = sessions.value.find(session => session.id === requestedSessionId) || sessions.value[0]
      activeSessionId.value = matchedSession.id
      messages.value = matchedSession.messages
    } catch {
      sessions.value = [fallbackSession]
      activeSessionId.value = fallbackSession.id
      messages.value = fallbackSession.messages
    } finally {
      isReady.value = true
      scheduleTask(persistTimer, persistNow)
    }
  }

  watch(storageKey, loadSessions, { immediate: true })
  watch(
    sessions,
    () => {
      if (!isReady.value) return
      scheduleTask(persistTimer, persistNow)
    },
    { deep: true }
  )
  watch(activeSessionId, () => {
    if (!isReady.value) return
    scheduleTask(persistTimer, persistNow)
  })

  onUnmounted(() => {
    if (persistTimer.value !== null) {
      window.clearTimeout(persistTimer.value)
      persistTimer.value = null
    }
    persistNow()
  })

  return {
    activeSession,
    activeSessionId,
    createNewSession,
    isReady,
    messages,
    sessions,
    persistNow,
    refreshActiveSessionTitle,
    selectSession,
    updateActiveSessionMetadata
  }
}
