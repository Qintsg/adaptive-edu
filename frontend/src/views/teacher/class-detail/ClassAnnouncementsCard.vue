<template>
  <n-card shadow="hover" class="announcement-card">
    <template #header>
      <div class="card-header">
        <span>班级公告</span>
        <n-button type="primary" size="small" @click="$emit('create')">发布公告</n-button>
      </div>
    </template>
    <div v-if="loading" class="announcement-loading">
      <n-skeleton :rows="2" animated />
    </div>
    <n-empty v-else-if="!announcements.length" description="暂无公告" :image-size="60" />
    <div v-else class="announcement-list">
      <div v-for="item in announcements" :key="item.id" class="announcement-item">
        <div class="announcement-header">
          <strong>{{ item.title }}</strong>
          <div class="announcement-actions">
            <n-button type="primary" text size="small" @click="$emit('edit', item)">编辑</n-button>
            <n-button type="error" text size="small" @click="$emit('delete', item.id)">删除</n-button>
          </div>
        </div>
        <p class="announcement-content">{{ item.content }}</p>
        <span class="announcement-time">{{ item.createdAt }}</span>
      </div>
    </div>
  </n-card>
</template>

<script setup lang="ts">
/**
 * 班级详情公告卡片。
 *
 * :Project: adaptive-edu
 * :File: ClassAnnouncementsCard.vue
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import type { AnnouncementRow } from './classDetailModels'
import type { Identifier } from '../teacherViewUtils'

defineProps<{
  announcements: AnnouncementRow[]
  loading: boolean
}>()

defineEmits<{
  create: []
  edit: [announcement: AnnouncementRow]
  delete: [id: Identifier]
}>()
</script>

<style scoped>
.announcement-card {
  margin-top: 16px;
}

.card-header,
.announcement-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.announcement-loading {
  padding: 12px;
}

.announcement-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.announcement-item {
  padding: 12px;
  border-radius: 8px;
  background: var(--fl-color-neutral-background-2);
  border: 1px solid var(--fl-color-stroke-1);
}

.announcement-header {
  margin-bottom: 6px;
}

.announcement-content {
  color: var(--fl-color-neutral-foreground-2);
  font-size: 14px;
  line-height: 1.6;
  margin: 0 0 6px;
  white-space: pre-line;
}

.announcement-time {
  color: var(--fl-color-neutral-foreground-3);
  font-size: 12px;
}
</style>
