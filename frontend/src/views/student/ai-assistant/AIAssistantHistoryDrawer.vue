<script setup lang="ts">
/**
 * 学生端 AI 助手会话历史抽屉。
 *
 * :Project: adaptive-edu
 * :File: AIAssistantHistoryDrawer.vue
 * :Author: Qintsg
 * :Date: 2026-06-14
 */
import AppIcon from '@/components/common/AppIcon.vue'

import {
  formatAssistantTimestamp,
  humanizeAssistantMode,
  type AssistantSessionRecord
} from './assistantTypes'

defineProps<{
  activeSessionId: string
  sessions: AssistantSessionRecord[]
  visible: boolean
}>()

const emit = defineEmits<{
  'new-session': []
  'select': [sessionId: string]
  'update:visible': [visible: boolean]
}>()

/**
 * 选择指定会话。
 *
 * :param sessionId: 会话 ID。
 * :returns: 无返回值。
 */
function selectSession(sessionId: string): void {
  emit('select', sessionId)
  emit('update:visible', false)
}
</script>

<template>
  <n-drawer :show="visible" placement="right" width="360px" @update:show="emit('update:visible', $event)">
    <n-drawer-content title="会话历史">
      <template #header-extra>
        <n-button size="small" type="primary" secondary @click="emit('new-session')">
          <template #icon>
            <AppIcon name="Add" />
          </template>
          新对话
        </n-button>
      </template>

      <div class="assistant-history">
        <n-empty v-if="!sessions.length" description="暂无会话记录">
          <template #extra>
            <n-button type="primary" secondary @click="emit('new-session')">
              <template #icon>
                <AppIcon name="Add" />
              </template>
              开始新对话
            </n-button>
          </template>
        </n-empty>

        <button
          v-for="session in sessions"
          :key="session.id"
          type="button"
          class="assistant-history__item"
          :class="{ active: session.id === activeSessionId }"
          @click="selectSession(session.id)"
        >
          <div class="assistant-history__head">
            <strong>{{ session.title }}</strong>
            <n-tag size="small" :bordered="false">{{ session.messages.length }} 条</n-tag>
          </div>
          <div class="assistant-history__meta">
            <span>{{ formatAssistantTimestamp(session.updatedAt) }}</span>
            <span>{{ humanizeAssistantMode(session.lastMode) }}</span>
          </div>
          <div v-if="session.selectedPoint" class="assistant-history__point">
            {{ session.selectedPoint.point_name }}
          </div>
        </button>
      </div>
    </n-drawer-content>
  </n-drawer>
</template>

<style scoped>
.assistant-history {
  display: grid;
  gap: 10px;
}

.assistant-history__item {
  display: grid;
  gap: 8px;
  width: 100%;
  padding: 12px 14px;
  border: 1px solid rgba(15, 108, 189, 0.08);
  border-radius: 8px;
  background: var(--bg-elevated);
  text-align: left;
  cursor: pointer;
  transition: border-color 0.2s ease, transform 0.2s ease;
}

.assistant-history__item:hover,
.assistant-history__item.active {
  border-color: rgba(15, 108, 189, 0.28);
  transform: translateY(-1px);
}

.assistant-history__head,
.assistant-history__meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.assistant-history__head strong {
  color: var(--text-primary);
}

.assistant-history__meta,
.assistant-history__point {
  color: var(--text-secondary);
  font-size: 12px;
}

.assistant-history__point {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

@media (max-width: 720px) {
  :deep(.n-drawer) {
    width: 100vw !important;
  }
}
</style>
