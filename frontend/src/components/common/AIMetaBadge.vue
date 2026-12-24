<script setup lang="ts">
/**
 * AI 输出透明化标识组件。
 *
 * :Project: adaptive-edu
 * :File: AIMetaBadge.vue
 * :Author: Qintsg
 * :Date: 2026-06-17
 */
import { computed } from 'vue'

import AppIcon from '@/components/common/AppIcon.vue'

import {
  describeAIMeta,
  getAIMetaTagType,
  normalizeAIMeta,
  type AIMeta
} from './aiMetaModels'
import {
  NTag,
  NTooltip
} from 'naive-ui'

const props = withDefaults(defineProps<{
  meta?: AIMeta | Record<string, unknown> | null
  compact?: boolean
  showClean?: boolean
}>(), {
  meta: null,
  compact: false,
  showClean: false
})

const normalizedMeta = computed(() => normalizeAIMeta(props.meta))
const visible = computed(() => Boolean(normalizedMeta.value && (props.showClean || normalizedMeta.value.degraded || normalizedMeta.value.sourceCount > 0)))
const tagType = computed(() => getAIMetaTagType(normalizedMeta.value))
const tooltipText = computed(() => describeAIMeta(normalizedMeta.value))
const labelText = computed(() => {
  const meta = normalizedMeta.value
  if (!meta) return ''
  if (props.compact && meta.degraded) return meta.label || '降级'
  if (props.compact && meta.sourceCount > 0) return `${meta.sourceCount} 条证据`
  return meta.label || (meta.degraded ? 'AI 输出已降级' : 'AI 输出')
})
</script>

<template>
  <n-tooltip v-if="visible" trigger="hover">
    <template #trigger>
      <n-tag class="ai-meta-badge" :type="tagType" size="small" :bordered="false">
        <template #icon>
          <AppIcon :name="normalizedMeta?.degraded ? 'Warning' : 'Info'" :size="14" />
        </template>
        {{ labelText }}
      </n-tag>
    </template>
    <div class="ai-meta-badge__tooltip">
      <strong>{{ normalizedMeta?.label }}</strong>
      <span>{{ tooltipText }}</span>
      <span v-if="normalizedMeta?.sourceCount">证据数量：{{ normalizedMeta.sourceCount }}</span>
    </div>
  </n-tooltip>
</template>

<style scoped>
.ai-meta-badge {
  max-width: 100%;
  vertical-align: middle;
}

.ai-meta-badge :deep(.n-tag__content) {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ai-meta-badge__tooltip {
  display: grid;
  gap: 4px;
  max-width: 260px;
  line-height: 1.5;
}

.ai-meta-badge__tooltip strong {
  font-weight: 700;
}

.ai-meta-badge__tooltip span {
  color: rgba(255, 255, 255, 0.92);
}
</style>
