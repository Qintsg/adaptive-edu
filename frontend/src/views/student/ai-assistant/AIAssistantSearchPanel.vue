<template>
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
        @click="emit('select', pointItem)"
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
        <n-button text type="primary" @click="emit('jump-to-map')">查看图谱</n-button>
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
              @click="item.point_id ? emit('jump-to-point', item.point_id) : undefined"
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
              @click="item.point_id ? emit('jump-to-point', item.point_id) : undefined"
            >
              {{ item.point_name }}
            </n-tag>
            <span v-if="!(selectedPoint.postrequisites || []).length" class="empty-text">暂无</span>
          </div>
        </div>
      </div>
    </div>
  </n-card>
</template>

<script setup lang="ts">
/**
 * AI 助手知识图谱检索面板。
 *
 * :Project: adaptive-edu
 * :File: AIAssistantSearchPanel.vue
 * :Author: Qintsg
 * :Date: 2026-06-18
 */
import { onMounted, ref, watch } from 'vue'
import { NButton, NCard, NEmpty, NInput, NProgress, NTag } from 'naive-ui'

import { extractApiErrorMessage, isApiErrorHandled } from '@/api'
import { searchGraphRAG } from '@/api/student/ai'
import { appMessage } from '@/utils/feedback'

import {
  normalizeAssistantPointSnapshot,
  type AssistantPointSnapshot
} from './assistantTypes'

const props = defineProps<{
  courseId: number | null
  selectedPoint: AssistantPointSnapshot | null
  initialKeyword?: string
}>()

const emit = defineEmits<{
  select: [pointItem: unknown]
  'jump-to-map': []
  'jump-to-point': [pointId: number]
}>()

const searchKeyword = ref('')
const searchLoading = ref(false)
const searchResults = ref<AssistantPointSnapshot[]>([])

/**
 * 执行图谱检索。
 *
 * :returns: 无返回值。
 */
async function runSearch(): Promise<void> {
  if (!props.courseId) {
    appMessage.warning('请先选择课程')
    return
  }
  const keyword = searchKeyword.value.trim()
  if (!keyword) {
    appMessage.warning('请输入检索关键词')
    return
  }

  searchLoading.value = true
  try {
    const searchResult = await searchGraphRAG({
      course_id: props.courseId,
      query: keyword,
      limit: 8
    })
    searchResults.value = Array.isArray(searchResult.matched_points)
      ? searchResult.matched_points
        .map((item: unknown) => normalizeAssistantPointSnapshot(item))
        .filter((item): item is AssistantPointSnapshot => item !== null)
      : []

    if (searchResults.value.length) {
      emit('select', searchResults.value[0])
    } else {
      emit('select', null)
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

watch(
  () => props.initialKeyword,
  (keyword) => {
    if (keyword) {
      searchKeyword.value = keyword
    }
  },
  { immediate: true }
)

onMounted(() => {
  if (props.initialKeyword) {
    void runSearch()
  }
})
</script>

<style scoped>
.search-panel {
  min-height: 0;
  height: 100%;
}

.search-panel :deep(.n-card__body) {
  height: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  gap: 14px;
}

.panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.panel-header-tags {
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  flex-wrap: wrap;
}

.search-box {
  display: flex;
  align-items: center;
  gap: 8px;
}

.search-input {
  flex: 1;
}

.search-results {
  display: grid;
  gap: 8px;
  max-height: min(30vh, 260px);
  overflow: auto;
  padding-right: 4px;
  flex: 0 0 auto;
}

.search-result-item {
  appearance: none;
  display: grid;
  gap: 8px;
  width: 100%;
  padding: 12px 14px;
  border: 1px solid rgba(15, 108, 189, 0.08);
  border-radius: 12px;
  background: var(--bg-elevated);
  text-align: left;
  cursor: pointer;
  transition: border-color 0.2s ease, transform 0.2s ease;
}

.search-result-main {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.search-result-main strong {
  color: var(--text-primary);
}

.search-result-main span {
  color: var(--text-secondary);
  font-size: 13px;
}

.search-result-meta {
  display: flex;
  align-items: center;
  justify-content: flex-start;
}

.search-result-item.active,
.search-result-item:hover {
  border-color: rgba(15, 108, 189, 0.28);
  transform: translateY(-1px);
}

.search-result-summary {
  display: block;
  margin: 0;
  line-height: 1.7;
  color: var(--text-secondary);
  overflow-wrap: anywhere;
}

.point-detail-card {
  display: grid;
  gap: 14px;
  padding: 16px;
  border: 1px solid rgba(15, 108, 189, 0.12);
  border-radius: 14px;
  background: var(--bg-elevated);
  flex: 1;
  min-height: 0;
  overflow: auto;
}

.detail-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.point-detail-card h3 {
  margin: 0;
  color: var(--text-primary);
}

.point-description {
  display: block;
  margin: 0;
  line-height: 1.7;
  color: var(--text-secondary);
  overflow-wrap: anywhere;
}

.point-mastery {
  display: grid;
  gap: 8px;
}

.relation-groups {
  display: grid;
  gap: 12px;
}

.relation-label {
  display: block;
  margin-bottom: 8px;
  color: var(--text-secondary);
  font-size: 13px;
}

.relation-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.relation-tag--clickable {
  cursor: pointer;
}

.empty-text {
  color: var(--text-placeholder);
  font-size: 13px;
}
</style>
