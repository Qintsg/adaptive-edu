<template>
  <n-drawer
    :show="show"
    placement="right"
    width="520px"
    display-directive="if"
    @update:show="emit('update:show', $event)"
  >
    <n-drawer-content title="日志详情" closable>
      <div v-if="log" class="log-detail">
        <div class="log-detail__header">
          <n-tag :type="log.is_success ? 'success' : 'error'" bordered>
            {{ log.is_success ? '成功' : '失败' }}
          </n-tag>
          <span>{{ log.created_at || '-' }}</span>
        </div>

        <n-descriptions :column="1" label-placement="left" bordered size="small">
          <n-descriptions-item label="用户">{{ log.username || '匿名' }}</n-descriptions-item>
          <n-descriptions-item label="模块">{{ log.module_display || log.module || '-' }}</n-descriptions-item>
          <n-descriptions-item label="操作">
            {{ log.action_type_display || log.action_type || '-' }}
          </n-descriptions-item>
          <n-descriptions-item label="描述">{{ log.description || '-' }}</n-descriptions-item>
          <n-descriptions-item label="请求">
            {{ log.request_method || '-' }} {{ log.request_path || '-' }}
          </n-descriptions-item>
          <n-descriptions-item label="响应码">{{ log.response_status || '-' }}</n-descriptions-item>
          <n-descriptions-item label="IP">{{ log.ip_address || '-' }}</n-descriptions-item>
          <n-descriptions-item label="User-Agent">{{ log.user_agent || '-' }}</n-descriptions-item>
          <n-descriptions-item label="错误信息">
            <n-text :type="log.error_message ? 'error' : 'default'">
              {{ log.error_message || '-' }}
            </n-text>
          </n-descriptions-item>
        </n-descriptions>

        <section class="log-detail__json-section">
          <div class="log-detail__section-head">
            <h3>请求上下文</h3>
            <n-button size="small" secondary @click="copyContext">
              <template #icon>
                <AppIcon name="Copy" />
              </template>
              复制上下文
            </n-button>
          </div>
          <n-code :code="formattedContext" language="json" word-wrap />
        </section>
      </div>
      <n-empty v-else description="请选择一条日志" />
    </n-drawer-content>
  </n-drawer>
</template>

<script setup lang="ts">
/**
 * 管理端日志详情抽屉。
 *
 * :Project: adaptive-edu
 * :File: LogDetailDrawer.vue
 * :Author: Qintsg
 * :Date: 2026-06-17
 */
import { computed } from 'vue'
import {
  NButton,
  NCode,
  NDescriptions,
  NDescriptionsItem,
  NDrawer,
  NDrawerContent,
  NEmpty,
  NTag,
  NText
} from 'naive-ui'

import AppIcon from '@/components/common/AppIcon.vue'
import type { AdminLogPayload } from '@/api/admin/log'
import { buildLogCopyPayload } from './logViewModels'

const props = defineProps<{
  show: boolean
  log: AdminLogPayload | null
}>()

const emit = defineEmits<{
  'update:show': [show: boolean]
  copy: [content: string]
}>()

const formattedContext = computed(() => (props.log ? buildLogCopyPayload(props.log) : '{}'))

/**
 * 请求复制当前日志上下文。
 *
 * :returns: 无返回值。
 */
function copyContext(): void {
  emit('copy', formattedContext.value)
}
</script>

<style scoped>
.log-detail {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.log-detail__header,
.log-detail__section-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
}

.log-detail__header {
  color: var(--text-secondary);
  font-size: 13px;
}

.log-detail__json-section {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.log-detail__section-head h3 {
  margin: 0;
  font-size: 15px;
}

:deep(.n-code) {
  max-height: 320px;
  overflow: auto;
  border: 1px solid var(--border-color);
  border-radius: 8px;
  padding: 12px;
  background: var(--card-bg);
}
</style>
