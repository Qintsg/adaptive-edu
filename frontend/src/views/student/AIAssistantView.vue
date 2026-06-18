<template>
  <div class="ai-assistant-view">
    <div class="assistant-layout">
      <n-card class="search-panel" shadow="hover">
        <template #header>
          <div class="panel-header">
            <span>知识图谱检索</span>
            <div class="panel-header-tags">
              <n-tag size="small" type="info">GraphRAG</n-tag>
              <n-tag size="small" type="success">课程上下文</n-tag>
            </div>
          </div>
        </template>

        <div class="search-box">
          <n-input
            v-model:value="searchKeyword"
            clearable
            placeholder="输入知识点名称、概念或问题关键词"
            class="search-input"
            @keyup.enter="runSearch"
          />
          <n-button :loading="searchLoading" @click="runSearch">检索</n-button>
        </div>

        <div v-if="searchResults.length" class="search-results">
          <button
            v-for="pointItem in searchResults"
            :key="pointItem.point_id"
            class="search-result-item"
            :class="{ active: selectedPoint?.point_id === pointItem.point_id }"
            @click="selectPoint(pointItem)"
          >
            <span class="search-result-main">
              <strong>{{ pointItem.point_name }}</strong>
              <span>{{ pointItem.chapter || '未分章' }}</span>
            </span>
            <span class="search-result-meta">
              <n-tag size="small" type="success">掌握度 {{ Math.round((pointItem.mastery_rate || 0) * 100) }}%</n-tag>
            </span>
            <span class="search-result-summary">{{ pointItem.description || '暂无摘要' }}</span>
          </button>
        </div>
        <n-empty v-else description="输入关键词后检索课程知识图谱" />

        <div v-if="selectedPoint" class="point-detail-card">
          <div class="detail-header">
            <h3>{{ selectedPoint.point_name }}</h3>
            <n-button text type="primary" @click="goToKnowledgeMap">查看图谱</n-button>
          </div>
          <p class="point-description">{{ selectedPoint.description || '暂无描述' }}</p>
          <div class="point-mastery">
            <span>当前掌握度</span>
            <n-progress :percentage="Math.round((selectedPoint.mastery_rate || 0) * 100)" :stroke-width="10" />
          </div>
          <div class="relation-groups">
            <div>
              <span class="relation-label">前置知识</span>
              <div class="relation-tags">
                <n-tag
                  v-for="item in selectedPoint.prerequisites || []"
                  :key="item.point_id ?? item.point_name"
                  size="small"
                  type="info"
                  :class="{ 'relation-tag--clickable': !!item.point_id }"
                  @click="item.point_id ? goToKnowledgeMapByPointId(item.point_id) : undefined"
                >
                  {{ item.point_name }}
                </n-tag>
                <span v-if="!(selectedPoint.prerequisites || []).length" class="empty-text">暂无</span>
              </div>
            </div>
            <div>
              <span class="relation-label">后续知识</span>
              <div class="relation-tags">
                <n-tag
                  v-for="item in selectedPoint.postrequisites || []"
                  :key="item.point_id ?? item.point_name"
                  size="small"
                  type="warning"
                  :class="{ 'relation-tag--clickable': !!item.point_id }"
                  @click="item.point_id ? goToKnowledgeMapByPointId(item.point_id) : undefined"
                >
                  {{ item.point_name }}
                </n-tag>
                <span v-if="!(selectedPoint.postrequisites || []).length" class="empty-text">暂无</span>
              </div>
            </div>
          </div>
        </div>
      </n-card>

      <n-card class="chat-panel" shadow="hover">
        <template #header>
          <div class="panel-header panel-header--chat">
            <div class="panel-header-copy">
              <span>图谱增强问答</span>
              <span v-if="chatLoading" class="chat-stage-status">{{ chatStageText }}</span>
            </div>
            <div class="panel-header-actions">
              <n-button size="small" secondary @click="startNewConversation">
                <template #icon>
                  <AppIcon name="Add" />
                </template>
                新对话
              </n-button>
              <n-button size="small" secondary @click="historyVisible = true">
                <template #icon>
                  <AppIcon name="List" />
                </template>
                历史
              </n-button>
              <n-button v-if="chatLoading" size="small" type="warning" secondary @click="handleStopGeneration">
                <template #icon>
                  <AppIcon name="Warning" />
                </template>
                停止生成
              </n-button>
            </div>
          </div>
        </template>

        <div ref="chatScrollRef" class="chat-history" @scroll="handleChatScroll">
          <div v-if="showLoadMoreBar" class="chat-history__more">
            <n-button text size="small" @click="loadMoreMessages">
              <template #icon>
                <AppIcon name="ChevronDown" />
              </template>
              查看更早消息
            </n-button>
            <span>已显示最近 {{ visibleMessages.length }} / {{ chatMessages.length }} 条</span>
          </div>

          <div v-if="!visibleMessages.length" class="chat-history__empty">
            <n-empty description="还没有开始对话">
              <template #extra>
                <n-button type="primary" secondary @click="startNewConversation">开始新对话</n-button>
              </template>
            </n-empty>
          </div>

          <AIAssistantMessageBubble
            v-for="(message, index) in visibleMessages"
            :key="message.id || `${message.role}-${currentMessageOffset + index}`"
            :index="currentMessageOffset + index"
            :is-latest="index === visibleMessages.length - 1"
            :message="message"
            @jump-point="goToKnowledgeMapByPointId"
            @retry="retryFromMessage"
          />
        </div>

        <div v-if="showScrollToBottom" class="chat-history__floating">
          <n-tooltip trigger="hover">
            <template #trigger>
              <n-button circle secondary @click="scrollToBottomForce">
                <AppIcon name="ChevronDown" />
              </n-button>
            </template>
            回到底部
          </n-tooltip>
        </div>

        <div class="chat-composer">
          <div class="composer-shortcuts">
            <n-button quaternary size="small" @click="quickFillQuestion(buildExplainPrompt())">
              <template #icon>
                <AppIcon name="Sparkle" />
              </template>
              解释当前知识点
            </n-button>
            <n-button quaternary size="small" @click="quickFillQuestion(buildPracticePrompt())">
              <template #icon>
                <AppIcon name="Task" />
              </template>
              出一道练习题
            </n-button>
          </div>

          <n-input
            v-model:value="questionInput"
            :rows="3"
            placeholder="输入你的问题，可以先检索知识点再追问，也可以直接围绕当前课程提问。"
            resize="none"
            type="textarea"
            @keydown="handleComposerKeydown"
          />

          <div class="composer-actions">
            <div class="composer-context">
              <n-tag v-if="selectedPoint" size="small" type="info">{{ selectedPoint.point_name }}</n-tag>
              <span v-else>当前未指定知识点，将按课程上下文检索。</span>
              <span class="composer-shortcut">Enter 发送 · Shift + Enter 换行</span>
            </div>
            <n-button
              type="primary"
              :disabled="chatLoading || !questionInput.trim()"
              :loading="chatLoading"
              @click="askQuestion"
            >
              发送问题
            </n-button>
          </div>
        </div>
      </n-card>
    </div>
  </div>

  <AIAssistantHistoryDrawer
    v-model:visible="historyVisible"
    :active-session-id="assistantActiveSessionId"
    :sessions="assistantSessionRecords"
    @new-session="startNewConversation"
    @select="handleSessionSelect"
  />
</template>

<script setup lang="ts">
/**
 * 学生端 AI 助手页面。
 *
 * :Project: adaptive-edu
 * :File: AIAssistantView.vue
 * :Author: Qintsg
 * :Date: 2026-06-14
 */
import { computed, nextTick, onMounted, ref, watch, type Ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { NButton, NCard, NEmpty, NInput, NProgress, NTag, NTooltip } from 'naive-ui'

import AppIcon from '@/components/common/AppIcon.vue'
import { normalizeAIMeta } from '@/components/common/aiMetaModels'
import { extractApiErrorMessage, isApiErrorHandled } from '@/api'
import { askGraphRAG, searchGraphRAG } from '@/api/student/ai'
import { getKnowledgePointDetail } from '@/api/student/knowledge'
import { useStudentAIStream, type StudentAIMessage } from '@/composables/useStudentAIStream'
import { useCourseStore } from '@/stores/course'
import { useUserStore } from '@/stores/user'
import { appMessage } from '@/utils/feedback'

import AIAssistantHistoryDrawer from './ai-assistant/AIAssistantHistoryDrawer.vue'
import AIAssistantMessageBubble from './ai-assistant/AIAssistantMessageBubble.vue'
import {
  buildAssistantSessionTitle,
  cloneAssistantPointSnapshot,
  normalizeAssistantPointSnapshot,
  type AssistantPointSnapshot
} from './ai-assistant/assistantTypes'
import { useAIAssistantSessions } from './ai-assistant/useAIAssistantSessions'

const route = useRoute()
const router = useRouter()
const courseStore = useCourseStore()
const userStore = useUserStore()

const searchKeyword = ref('')
const searchLoading = ref(false)
const searchResults = ref<AssistantPointSnapshot[]>([])
const selectedPoint = ref<AssistantPointSnapshot | null>(null)
const questionInput = ref('')
const historyVisible = ref(false)
const chatScrollRef = ref<HTMLElement | null>(null)
const stickToBottom = ref(true)
const visibleMessageCount = ref(80)
const DEFAULT_VISIBLE_MESSAGE_COUNT = 80
const LOAD_MORE_STEP = 40

const assistantSessions = useAIAssistantSessions({
  userId: computed(() => userStore.userId ?? null),
  courseId: computed(() => courseStore.courseId ?? null)
})

const assistantSessionMessages = assistantSessions.messages
const assistantActiveSessionId = assistantSessions.activeSessionId
const assistantSessionRecords = assistantSessions.sessions
const chatMessages = assistantSessionMessages as Ref<StudentAIMessage[]>

/**
 * 检查课程上下文是否可用。
 *
 * :returns: 是否可继续。
 */
function ensureCourseSelected(): boolean {
  if (!courseStore.courseId) {
    appMessage.warning('请先选择课程后再使用 AI 助手')
    router.push('/student/course-select')
    return false
  }
  return true
}

/**
 * 滚动到聊天底部。
 *
 * :returns: 无返回值。
 */
async function scrollToBottom(): Promise<void> {
  await nextTick()
  if (!stickToBottom.value || !chatScrollRef.value) {
    return
  }
  chatScrollRef.value.scrollTop = chatScrollRef.value.scrollHeight
}

/**
 * 强制滚动到聊天底部。
 *
 * :returns: 无返回值。
 */
async function scrollToBottomForce(): Promise<void> {
  stickToBottom.value = true
  await nextTick()
  if (!chatScrollRef.value) {
    return
  }
  chatScrollRef.value.scrollTop = chatScrollRef.value.scrollHeight
}

const {
  createAssistantMessage,
  createUserMessage: createStreamUserMessage,
  lastMode,
  loading: chatLoading,
  sendStreamMessage,
  stageText: chatStageText,
  stopGeneration
} = useStudentAIStream({
  messages: chatMessages,
  scrollToBottom,
  inlineErrorFallback: false
})

const currentMessageOffset = computed(() => Math.max(0, assistantSessionMessages.value.length - visibleMessageCount.value))
const visibleMessages = computed(() => assistantSessionMessages.value.slice(currentMessageOffset.value))
const showLoadMoreBar = computed(() => assistantSessionMessages.value.length > visibleMessageCount.value)
const showScrollToBottom = computed(() => !stickToBottom.value && assistantSessionMessages.value.length > 0)

/**
 * 选择并加载知识点详情。
 *
 * :param pointItem: 待选知识点。
 * :returns: 无返回值。
 */
async function selectPoint(pointItem: unknown): Promise<void> {
  const snapshot = normalizeAssistantPointSnapshot(pointItem)
  if (!snapshot) {
    return
  }

  selectedPoint.value = snapshot
  assistantSessions.updateActiveSessionMetadata({
    selectedPoint: snapshot,
    title: buildAssistantSessionTitle(assistantSessionMessages.value, snapshot)
  })

  try {
    const detail = await getKnowledgePointDetail(snapshot.point_id, courseStore.courseId, {
      includeGraphRag: false
    })
    const detailedSnapshot = normalizeAssistantPointSnapshot(detail)
    if (detailedSnapshot) {
      selectedPoint.value = detailedSnapshot
      assistantSessions.updateActiveSessionMetadata({
        selectedPoint: detailedSnapshot,
        title: buildAssistantSessionTitle(assistantSessionMessages.value, detailedSnapshot)
      })
    }
  } catch (error) {
    console.error('加载知识点详情失败:', error)
  }
}

/**
 * 执行图谱检索。
 *
 * :returns: 无返回值。
 */
async function runSearch(): Promise<void> {
  if (!ensureCourseSelected()) return
  const keyword = searchKeyword.value.trim()
  if (!keyword) {
    appMessage.warning('请输入检索关键词')
    return
  }

  searchLoading.value = true
  try {
    const searchResult = await searchGraphRAG({
      course_id: courseStore.courseId,
      query: keyword,
      limit: 8
    })
    searchResults.value = Array.isArray(searchResult.matched_points)
      ? searchResult.matched_points
        .map((item: unknown) => normalizeAssistantPointSnapshot(item))
        .filter((item): item is AssistantPointSnapshot => item !== null)
      : []

    if (searchResults.value.length) {
      await selectPoint(searchResults.value[0])
    } else {
      selectedPoint.value = null
      assistantSessions.updateActiveSessionMetadata({
        selectedPoint: null,
        title: buildAssistantSessionTitle(assistantSessionMessages.value, null)
      })
    }
  } catch (error) {
    console.error('GraphRAG 检索失败:', error)
    if (!isApiErrorHandled(error)) {
      appMessage.error(extractApiErrorMessage(error, '知识图谱检索失败'))
    }
  } finally {
    searchLoading.value = false
  }
}

/**
 * 处理聊天滚动。
 *
 * :returns: 无返回值。
 */
function handleChatScroll(): void {
  const element = chatScrollRef.value
  if (!element) return

  const distanceToBottom = element.scrollHeight - element.scrollTop - element.clientHeight
  stickToBottom.value = distanceToBottom <= 24
}

/**
 * 加载更早消息。
 *
 * :returns: 无返回值。
 */
async function loadMoreMessages(): Promise<void> {
  visibleMessageCount.value = Math.min(chatMessages.value.length, visibleMessageCount.value + LOAD_MORE_STEP)
  stickToBottom.value = false
  await nextTick()
  if (chatScrollRef.value) {
    chatScrollRef.value.scrollTop = 0
  }
}

/**
 * 生成“解释当前知识点”模板。
 *
 * :returns: 模板文本。
 */
function buildExplainPrompt(): string {
  const pointName = selectedPoint.value?.point_name || '当前知识点'
  return `解释${pointName}，并给出一个最容易混淆的点。`
}

/**
 * 生成“练习题”模板。
 *
 * :returns: 模板文本。
 */
function buildPracticePrompt(): string {
  const pointName = selectedPoint.value?.point_name || '当前知识点'
  return `出一道关于${pointName}的练习题，并附上简短解析。`
}

/**
 * 预填问题输入框。
 *
 * :param question: 模板问题。
 * :returns: 无返回值。
 */
function quickFillQuestion(question: string): void {
  questionInput.value = question
}

/**
 * 创建并发送一个问题。
 *
 * :param questionText: 问题文本。
 * :param options: 附加选项。
 * :returns: 无返回值。
 */
async function submitQuestion(
  questionText: string,
  options: { appendUserMessage?: boolean; historyCutoffIndex?: number } = {}
): Promise<void> {
  if (!ensureCourseSelected()) return
  const normalizedQuestion = questionText.trim()
  if (!normalizedQuestion || chatLoading.value) {
    return
  }

  const submissionSessionId = assistantActiveSessionId.value
  const isSubmissionSessionActive = (): boolean => assistantActiveSessionId.value === submissionSessionId

  const shouldAppendUserMessage = options.appendUserMessage !== false
  if (shouldAppendUserMessage) {
    chatMessages.value.push(createStreamUserMessage(normalizedQuestion))
    questionInput.value = ''
    assistantSessions.refreshActiveSessionTitle()
  }

  const assistantMessage = createAssistantMessage()
  chatMessages.value.push(assistantMessage)
  stickToBottom.value = true
  visibleMessageCount.value = Math.max(DEFAULT_VISIBLE_MESSAGE_COUNT, chatMessages.value.length)
  await scrollToBottomForce()

  const historyCutoffIndex = Math.max(
    0,
    options.historyCutoffIndex ?? (chatMessages.value.length - (shouldAppendUserMessage ? 2 : 1))
  )
  const history = chatMessages.value.slice(0, historyCutoffIndex).map(message => ({
    role: message.role,
    content: message.content
  }))

  try {
    await sendStreamMessage({
      question: normalizedQuestion,
      assistantMessage,
      payload: {
        course_id: courseStore.courseId,
        point_id: selectedPoint.value?.point_id || null
      },
      history,
      onDone: async (streamPayload) => {
        if (streamPayload.type === 'done' && streamPayload.matched_point) {
          await selectPoint(streamPayload.matched_point)
        }
      }
    })

    if (!isSubmissionSessionActive() || assistantMessage.status === 'stopped') {
      return
    }

    if (!assistantMessage.content) {
      if (!isSubmissionSessionActive()) {
        return
      }
      const result = await askGraphRAG({
        course_id: courseStore.courseId,
        point_id: selectedPoint.value?.point_id || null,
        question: normalizedQuestion
      })

      if (!isSubmissionSessionActive()) {
        return
      }

      assistantMessage.content = result.reply || '暂无回复'
      assistantMessage.sources = result.sources || []
      assistantMessage.matchedPoint = result.matched_point || null
      assistantMessage.mode = result.mode || 'graph_rag'
      assistantMessage.queryModes = result.query_modes || []
      assistantMessage.keyPoints = result.key_points || []
      assistantMessage.aiMeta = normalizeAIMeta(result.ai_meta)
      assistantMessage.streamed = false
      assistantMessage.status = 'done'
      assistantMessage.errorMessage = ''
      assistantMessage.updatedAt = Date.now()
      lastMode.value = assistantMessage.mode

      if (result.matched_point) {
        await selectPoint(result.matched_point)
      }
    }

    if (!isSubmissionSessionActive()) {
      return
    }

    assistantSessions.updateActiveSessionMetadata({
      lastMode: lastMode.value,
      title: buildAssistantSessionTitle(assistantSessionMessages.value, selectedPoint.value)
    })
  } catch (error) {
    if (!isSubmissionSessionActive()) {
      return
    }
    console.error('GraphRAG 问答失败:', error)
    assistantMessage.status = 'error'
    assistantMessage.errorMessage = extractApiErrorMessage(error, '请稍后重试')
    assistantMessage.content = `抱歉，AI 助手暂时无法回复：${assistantMessage.errorMessage}`
  } finally {
    if (isSubmissionSessionActive()) {
      assistantSessions.refreshActiveSessionTitle()
      await scrollToBottomForce()
    }
  }
}

/**
 * 发起提问。
 *
 * :returns: 无返回值。
 */
async function askQuestion(): Promise<void> {
  await submitQuestion(questionInput.value)
}

/**
 * 处理重试。
 *
 * :param messageIndex: 失败消息在完整消息数组中的索引。
 * :returns: 无返回值。
 */
async function retryFromMessage(messageIndex: number): Promise<void> {
  const sourceUserMessage = chatMessages.value[messageIndex - 1]
  if (!sourceUserMessage || sourceUserMessage.role !== 'user') {
    appMessage.warning('当前消息无法重新生成')
    return
  }

  await submitQuestion(sourceUserMessage.content, {
    appendUserMessage: false,
    historyCutoffIndex: Math.max(0, messageIndex - 1)
  })
}

/**
 * 停止当前生成。
 *
 * :returns: 无返回值。
 */
function handleStopGeneration(): void {
  if (!chatLoading.value) return
  stopGeneration('已停止生成')
  assistantSessions.updateActiveSessionMetadata({
    lastMode: lastMode.value,
    title: buildAssistantSessionTitle(assistantSessionMessages.value, selectedPoint.value)
  })
}

/**
 * 切换到历史会话。
 *
 * :param sessionId: 会话 ID。
 * :returns: 无返回值。
 */
async function handleSessionSelect(sessionId: string): Promise<void> {
  if (chatLoading.value) {
    handleStopGeneration()
  }
  if (!assistantSessions.selectSession(sessionId)) {
    appMessage.warning('切换会话失败')
    return
  }
  questionInput.value = ''
  visibleMessageCount.value = DEFAULT_VISIBLE_MESSAGE_COUNT
  stickToBottom.value = true
  await scrollToBottomForce()
}

/**
 * 创建新会话。
 *
 * :returns: 无返回值。
 */
async function startNewConversation(): Promise<void> {
  if (chatLoading.value) {
    handleStopGeneration()
  }
  assistantSessions.createNewSession(cloneAssistantPointSnapshot(selectedPoint.value))
  questionInput.value = ''
  visibleMessageCount.value = DEFAULT_VISIBLE_MESSAGE_COUNT
  stickToBottom.value = true
  historyVisible.value = false
  await scrollToBottomForce()
}

/**
 * 跳转到知识图谱。
 *
 * :param pointId: 知识点 ID。
 * :returns: 无返回值。
 */
function goToKnowledgeMapByPointId(pointId: number): void {
  if (!pointId) return
  router.push({
    path: '/student/knowledge-map',
    query: {
      pointId: String(pointId),
      keyword: selectedPoint.value?.point_name || ''
    }
  })
}

/**
 * 跳转到当前选中知识点。
 *
 * :returns: 无返回值。
 */
function goToKnowledgeMap(): void {
  if (!selectedPoint.value?.point_id) {
    appMessage.warning('请先选择知识点')
    return
  }
  goToKnowledgeMapByPointId(selectedPoint.value.point_id)
}

/**
 * 处理输入框键盘事件。
 *
 * :param event: 键盘事件。
 * :returns: 无返回值。
 */
function handleComposerKeydown(event: KeyboardEvent): void {
  if (
    event.key !== 'Enter'
    || event.shiftKey
    || event.ctrlKey
    || event.altKey
    || event.metaKey
    || event.isComposing
  ) {
    return
  }

  event.preventDefault()
  void askQuestion()
}

watch(
  assistantActiveSessionId,
  async () => {
    selectedPoint.value = cloneAssistantPointSnapshot(assistantSessions.activeSession.value?.selectedPoint ?? null)
    visibleMessageCount.value = DEFAULT_VISIBLE_MESSAGE_COUNT
    stickToBottom.value = true
    await scrollToBottomForce()
  },
  { immediate: true }
)

watch(
  () => assistantSessions.activeSession.value?.selectedPoint,
  (snapshot) => {
    if (snapshot) {
      selectedPoint.value = cloneAssistantPointSnapshot(snapshot)
    }
  },
  { deep: true }
)

onMounted(async () => {
  if (!ensureCourseSelected()) return
  const keyword = String(route.query.keyword || '').trim()
  const pointId = Number(route.query.pointId || 0)
  if (pointId) {
    selectedPoint.value = {
      point_id: pointId,
      point_name: keyword || '当前知识点',
      chapter: '',
      description: '',
      mastery_rate: 0,
      prerequisites: [],
      postrequisites: []
    }
    await selectPoint(selectedPoint.value)
  }
  if (keyword) {
    searchKeyword.value = keyword
    await runSearch()
  }
})
</script>

<style scoped src="./AIAssistantView.css"></style>
