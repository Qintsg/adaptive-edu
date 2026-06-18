<template>
  <!-- Standard content card with optional request-state rendering to keep pages visually aligned. -->
  <n-card class="section-card" hoverable>
    <template v-if="title || $slots.header" #header>
      <div class="section-card__header">
        <div>
          <h3 v-if="title" class="section-card__title">{{ title }}</h3>
          <p v-if="description" class="section-card__description">{{ description }}</p>
        </div>
        <slot name="header" />
      </div>
    </template>
    <div v-if="status === 'loading'" class="section-card__state section-card__state--loading">
      <slot name="loading">
        <n-skeleton text :repeat="skeletonRows" animated />
      </slot>
    </div>

    <div v-else-if="status === 'empty'" class="section-card__state">
      <slot name="empty">
        <n-empty :description="emptyTitle" :image-size="emptyImageSize">
          <template v-if="emptyDescription || $slots.emptyAction" #extra>
            <p v-if="emptyDescription" class="section-card__state-description">{{ emptyDescription }}</p>
            <slot name="emptyAction" />
          </template>
        </n-empty>
      </slot>
    </div>

    <div v-else-if="status === 'error'" class="section-card__state">
      <slot name="error">
        <n-result status="error" :title="errorTitle" :description="errorDescription">
          <template #footer>
            <n-button type="primary" secondary @click="$emit('retry')">{{ retryText }}</n-button>
          </template>
        </n-result>
      </slot>
    </div>

    <slot v-else />
  </n-card>
</template>

<script setup lang="ts">
/**
 * 通用内容卡片组件。
 *
 * :Project: adaptive-edu
 * :File: SectionCard.vue
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import { NButton, NCard, NEmpty, NResult, NSkeleton } from 'naive-ui'

export type SectionCardStatus = 'ready' | 'loading' | 'empty' | 'error'

withDefaults(defineProps<{
  title?: string
  description?: string
  status?: SectionCardStatus
  skeletonRows?: number
  emptyTitle?: string
  emptyDescription?: string
  emptyImageSize?: number
  errorTitle?: string
  errorDescription?: string
  retryText?: string
}>(), {
  title: '',
  description: '',
  status: 'ready',
  skeletonRows: 3,
  emptyTitle: '暂无数据',
  emptyDescription: '',
  emptyImageSize: 96,
  errorTitle: '加载失败',
  errorDescription: '请检查网络连接后重试',
  retryText: '重试'
})

defineEmits<{
  retry: []
}>()
</script>

<style scoped>
/* Header keeps summary text and injected actions separated without forcing a fixed layout. */
.section-card__header {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  align-items: flex-start;
}

.section-card__title {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  color: var(--text-primary);
}

.section-card__description {
  margin: 6px 0 0;
  font-size: 13px;
  color: var(--text-secondary);
}

.section-card__state {
  min-height: 180px;
  display: grid;
  place-items: center;
  padding: 24px;
}

.section-card__state--loading {
  display: block;
  min-height: 148px;
}

.section-card__state-description {
  max-width: 360px;
  margin: 0 0 12px;
  color: var(--text-secondary);
  font-size: 13px;
  line-height: 1.6;
  text-align: center;
}
</style>
