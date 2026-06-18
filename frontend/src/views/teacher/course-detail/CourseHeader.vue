<template>
  <n-card class="course-header" shadow="never">
    <div class="header-row">
      <div class="header-info">
        <n-button text @click="$emit('back')">
          <template #icon>
            <AppIcon name="ArrowLeft" />
          </template>
          返回课程列表
        </n-button>
        <h2>{{ course.name || '课程详情' }}</h2>
        <n-tag :type="course.isPublic ? 'success' : 'info'">{{ course.isPublic ? '已发布' : '草稿' }}</n-tag>
      </div>
      <div class="header-actions">
        <n-button type="primary" @click="$emit('edit')">编辑课程</n-button>
      </div>
    </div>
    <p v-if="course.description" class="course-desc">{{ course.description }}</p>
  </n-card>
</template>

<script setup lang="ts">
/**
 * 课程详情头部。
 *
 * :Project: adaptive-edu
 * :File: CourseHeader.vue
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import AppIcon from '@/components/common/AppIcon.vue'
import type { CourseInfo } from './courseDetailModels'

defineProps<{
  course: CourseInfo
}>()

defineEmits<{
  back: []
  edit: []
}>()
</script>

<style scoped>
.course-header {
  margin-bottom: 16px;
  background: var(--fl-color-brand-background);
  border: none;
  color: #fff;
}

.course-header :deep(.n-card__body) {
  padding: 20px 24px;
  background: transparent;
  color: inherit;
}

.header-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  flex-wrap: wrap;
}

.header-info {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.header-info h2 {
  margin: 0;
  font-size: 22px;
}

.header-info :deep(.n-button) {
  color: rgba(255, 255, 255, 0.9);
}

.course-desc {
  margin: 8px 0 0;
  opacity: 0.88;
  font-size: 14px;
}
</style>
