<script setup lang="ts">
/**
 * 学生端 AI 助手消息气泡。
 *
 * :Project: adaptive-edu
 * :File: AIAssistantMessageBubble.vue
 * :Author: Qintsg
 * :Date: 2026-06-14
 */
import { computed, ref } from 'vue'

import AppIcon from '@/components/common/AppIcon.vue'
import AIMetaBadge from '@/components/common/AIMetaBadge.vue'
import { appMessage } from '@/utils/feedback'

import {
  formatAssistantTimestamp,
  humanizeAssistantMode,
  humanizeAssistantQueryMode,
  isAssistantModeDegraded,
  normalizeAssistantPointSnapshot,
  normalizeAssistantSourceList,
  type AssistantSessionMessage,
  type AssistantSourceItem
} from './assistantTypes'
import { renderAssistantMarkdown } from './assistantMarkdown'

const props = defineProps<{
  index: number
  isLatest: boolean
  message: AssistantSessionMessage
}>()

const emit = defineEmits<{
  jumpPoint: [pointId: number]
  retry: [index: number]
}>()

const expandedSourceId = ref('')

const renderedContent = computed(() => {
  return props.message.role === 'assistant'
    ? renderAssistantMarkdown(props.message.content)
    : renderAssistantMarkdown(props.message.content)
})

const sourceItems = computed(() => normalizeAssistantSourceList(props.message.sources))
const matchedPoint = computed(() => normalizeAssistantPointSnapshot(props.message.matchedPoint))

const messageTitle = computed(() => props.message.role === 'user' ? '我' : 'AI 助手')
const messageTimestamp = computed(() => formatAssistantTimestamp(props.message.updatedAt || props.message.createdAt || Date.now()))
const isRetryable = computed(() => props.isLatest && props.message.role === 'assistant' && (props.message.status === 'error' || props.message.status === 'stopped'))
const showSourcePanel = computed(() => sourceItems.value.length > 0)

/**
 * 获取气泡模式标签的颜色。
 *
 * :returns: Naive UI 标签类型。
 */
function modeTagType(): 'info' | 'warning' | 'default' {
  return isAssistantModeDegraded(props.message.mode) ? 'warning' : 'info'
}

/**
 * 复制文字到剪贴板。
 *
 * :param text: 待复制内容。
 * :param successMessage: 成功提示。
 * :returns: 无返回值。
 */
async function copyText(text: string, successMessage: string): Promise<void> {
  const normalizedText = String(text || '').trim()
  if (!normalizedText) {
    appMessage.warning('没有可复制的内容')
    return
  }

  try {
    if (!navigator.clipboard?.writeText) {
      throw new Error('clipboard-unavailable')
    }
    await navigator.clipboard.writeText(normalizedText)
    appMessage.success(successMessage)
  } catch {
    appMessage.warning('当前环境不支持自动复制，请手动复制')
  }
}

/**
 * 复制整条消息。
 *
 * :returns: 无返回值。
 */
function copyMessage(): void {
  void copyText(props.message.content, '消息已复制')
}

/**
 * 复制代码块内容。
 *
 * :param event: 点击事件。
 * :returns: 无返回值。
 */
function handleMarkdownClick(event: MouseEvent): void {
  const target = event.target as HTMLElement | null
  if (!target) return

  const button = target.closest('.assistant-markdown__code-copy') as HTMLButtonElement | null
  if (!button) return

  const codeBlock = button.parentElement?.querySelector('pre code') as HTMLElement | null
  if (!codeBlock) return

  void copyText(codeBlock.textContent || '', '代码块已复制')
}

/**
 * 切换来源摘要显示。
 *
 * :param sourceId: 来源 ID。
 * :returns: 无返回值。
 */
function toggleSource(sourceId: string): void {
  expandedSourceId.value = expandedSourceId.value === sourceId ? '' : sourceId
}

/**
 * 打开来源链接。
 *
 * :param source: 来源条目。
 * :returns: 无返回值。
 */
function openSourceUrl(source: AssistantSourceItem): void {
  if (!source.url) return
  window.open(source.url, '_blank', 'noopener,noreferrer')
}

/**
 * 跳转到来源知识点。
 *
 * :param source: 来源条目。
 * :returns: 无返回值。
 */
function jumpSourcePoint(source: AssistantSourceItem): void {
  if (source.pointId) {
    emit('jumpPoint', source.pointId)
  }
}
</script>

<template>
  <article class="assistant-message" :class="[message.role, message.status, { 'is-latest': isLatest }]">
    <div class="assistant-message__shell">
      <header class="assistant-message__head">
        <div class="assistant-message__title">
          <span class="assistant-message__role">{{ messageTitle }}</span>
          <n-tag v-if="message.role === 'assistant'" size="small" :type="modeTagType()" :bordered="false">
            {{ humanizeAssistantMode(message.mode) }}
          </n-tag>
          <n-tag v-if="message.status === 'streaming'" size="small" type="info" :bordered="false">生成中</n-tag>
          <n-tag v-else-if="message.status === 'stopped'" size="small" type="warning" :bordered="false">已停止</n-tag>
          <n-tag v-else-if="message.status === 'error'" size="small" type="error" :bordered="false">失败</n-tag>
          <AIMetaBadge v-if="message.role === 'assistant'" :meta="message.aiMeta" compact />
        </div>
        <div class="assistant-message__actions">
          <n-tooltip trigger="hover">
            <template #trigger>
              <n-button circle quaternary size="small" aria-label="复制消息" @click="copyMessage">
                <AppIcon name="Copy" />
              </n-button>
            </template>
            复制消息
          </n-tooltip>
          <n-tooltip v-if="isRetryable" trigger="hover">
            <template #trigger>
              <n-button circle quaternary size="small" aria-label="重新生成" @click="$emit('retry', index)">
                <AppIcon name="ArrowSync" />
              </n-button>
            </template>
            重新生成
          </n-tooltip>
        </div>
      </header>

      <div class="assistant-message__content" @click="handleMarkdownClick">
        <div class="assistant-message__markdown" v-html="renderedContent" />
        <span v-if="message.status === 'streaming'" class="assistant-message__cursor">▍</span>
      </div>

      <div v-if="message.role === 'assistant' && (message.errorMessage || message.status === 'stopped')" class="assistant-message__notice">
        <n-tag v-if="message.status === 'stopped'" size="small" type="warning" :bordered="false">已停止生成，保留了已收到内容</n-tag>
        <n-tag v-else-if="message.errorMessage" size="small" type="error" :bordered="false">
          {{ message.errorMessage }}
        </n-tag>
      </div>

      <div v-if="message.role === 'assistant' && matchedPoint && matchedPoint.point_id > 0" class="assistant-message__point">
        <div class="assistant-message__point-copy">
          <span class="assistant-message__point-label">命中知识点</span>
          <strong>{{ matchedPoint.point_name }}</strong>
        </div>
        <n-button text type="primary" size="small" @click="emit('jumpPoint', matchedPoint.point_id)">
          跳到图谱
        </n-button>
      </div>

      <section v-if="message.role === 'assistant' && showSourcePanel" class="assistant-message__sources">
        <div class="assistant-message__source-tags">
          <n-tag
            v-for="source in sourceItems"
            :key="source.id"
            :type="expandedSourceId === source.id ? 'primary' : 'default'"
            :bordered="false"
            size="small"
            class="assistant-message__source-tag"
            @click="toggleSource(source.id)"
          >
            {{ source.title }}
          </n-tag>
        </div>

        <div v-if="expandedSourceId" class="assistant-message__source-card">
          <template v-for="source in sourceItems" :key="source.id">
            <div v-if="source.id === expandedSourceId" class="assistant-message__source-card-inner">
              <div class="assistant-message__source-card-head">
                <div>
                  <strong>{{ source.title }}</strong>
                  <div class="assistant-message__source-meta">
                    <span>{{ humanizeAssistantQueryMode(source.queryMode) }}</span>
                    <span v-if="source.retrievalSource">{{ source.retrievalSource }}</span>
                    <span>{{ source.kind }}</span>
                  </div>
                </div>
                <div class="assistant-message__source-actions">
                  <n-button
                    v-if="source.pointId"
                    text
                    type="primary"
                    size="small"
                    @click="jumpSourcePoint(source)"
                  >
                    跳图谱
                  </n-button>
                  <n-button
                    v-if="source.url"
                    text
                    type="primary"
                    size="small"
                    @click="openSourceUrl(source)"
                  >
                    打开原文
                  </n-button>
                </div>
              </div>
              <p>{{ source.excerpt || '暂无摘要' }}</p>
            </div>
          </template>
        </div>
      </section>

      <div v-if="message.role === 'assistant' && message.keyPoints.length" class="assistant-message__keypoints">
        <n-tag v-for="keyPoint in message.keyPoints" :key="keyPoint" size="small" type="info" :bordered="false">
          {{ keyPoint }}
        </n-tag>
      </div>
    </div>
    <footer class="assistant-message__footer">
      <span>{{ messageTimestamp }}</span>
      <span v-if="message.queryModes.length">检索模式：{{ message.queryModes.map(humanizeAssistantQueryMode).join(' · ') }}</span>
    </footer>
  </article>
</template>

<style scoped>
.assistant-message {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.assistant-message.user {
  align-items: flex-end;
}

.assistant-message__shell {
  width: min(100%, 820px);
  padding: 14px 16px;
  border: 1px solid rgba(15, 108, 189, 0.08);
  border-radius: 10px;
  background: var(--bg-elevated);
}

.assistant-message.user .assistant-message__shell {
  background: linear-gradient(135deg, rgba(15, 108, 189, 0.94), rgba(91, 157, 237, 0.84));
  color: #fff;
}

.assistant-message__head,
.assistant-message__title,
.assistant-message__actions,
.assistant-message__point,
.assistant-message__source-card-head,
.assistant-message__source-meta,
.assistant-message__source-actions,
.assistant-message__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.assistant-message__title {
  flex-wrap: wrap;
  justify-content: flex-start;
}

.assistant-message__role {
  font-weight: 600;
}

.assistant-message__content {
  margin-top: 12px;
  line-height: 1.75;
  overflow-wrap: anywhere;
}

.assistant-message__markdown :deep(p),
.assistant-message__markdown :deep(li) {
  margin: 0.4em 0;
}

.assistant-message__markdown :deep(pre) {
  position: relative;
  margin: 12px 0;
  padding-top: 40px;
}

.assistant-message__markdown :deep(.assistant-markdown__code-block) {
  position: relative;
}

.assistant-message__markdown :deep(.assistant-markdown__code-copy) {
  position: absolute;
  top: 10px;
  right: 10px;
  z-index: 1;
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid rgba(15, 108, 189, 0.16);
  background: rgba(255, 255, 255, 0.9);
  color: var(--color-primary, #0f6cbd);
  font-size: 12px;
  cursor: pointer;
}

.assistant-message.user .assistant-message__markdown :deep(.assistant-markdown__code-copy) {
  background: rgba(255, 255, 255, 0.16);
  color: #fff;
}

.assistant-message__cursor {
  margin-left: 2px;
  animation: assistant-cursor-blink 1.2s steps(1, end) infinite;
}

.assistant-message__notice,
.assistant-message__keypoints,
.assistant-message__sources {
  margin-top: 12px;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.assistant-message__point {
  margin-top: 12px;
  padding: 10px 12px;
  border-radius: 8px;
  background: rgba(15, 108, 189, 0.06);
}

.assistant-message__point-copy {
  display: grid;
  gap: 2px;
}

.assistant-message__point-label {
  color: var(--text-secondary);
  font-size: 12px;
}

.assistant-message__source-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.assistant-message__source-tag {
  cursor: pointer;
}

.assistant-message__source-card {
  margin-top: 10px;
  padding: 12px;
  border-radius: 8px;
  border: 1px solid rgba(15, 108, 189, 0.12);
  background: var(--bg-soft, rgba(15, 108, 189, 0.04));
}

.assistant-message__source-card-inner {
  display: grid;
  gap: 10px;
}

.assistant-message__source-card-head {
  align-items: flex-start;
}

.assistant-message__source-meta {
  margin-top: 4px;
  justify-content: flex-start;
  flex-wrap: wrap;
  color: var(--text-secondary);
  font-size: 12px;
}

.assistant-message__source-actions {
  flex-shrink: 0;
}

.assistant-message__source-card p {
  margin: 0;
  line-height: 1.7;
  color: var(--text-secondary);
  overflow-wrap: anywhere;
}

.assistant-message__footer {
  padding: 0 4px;
  color: var(--text-secondary);
  font-size: 12px;
  flex-wrap: wrap;
}

@keyframes assistant-cursor-blink {
  0%, 49% { opacity: 1; }
  50%, 100% { opacity: 0; }
}

@media (max-width: 720px) {
  .assistant-message__shell {
    width: 100%;
  }

  .assistant-message__head,
  .assistant-message__point,
  .assistant-message__source-card-head,
  .assistant-message__footer {
    align-items: flex-start;
    flex-direction: column;
  }
}
</style>
