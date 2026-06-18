<template>
  <div>
    <div class="tab-toolbar">
      <n-select
        :value="filter.type"
        placeholder="题目类型"
        clearable
        size="small"
        :options="questionTypeOptions"
        class="type-filter"
        @update:value="$emit('update:type', String($event ?? ''))"
      />
      <n-input
        :value="filter.keyword"
        placeholder="搜索题目"
        clearable
        size="small"
        class="keyword-filter"
        @update:value="$emit('update:keyword', $event)"
        @keyup.enter="$emit('search')"
      />
      <n-button size="small" @click="$emit('search')">搜索</n-button>
      <n-button type="primary" size="small" @click="$emit('open-full')">前往完整题库</n-button>
    </div>
    <n-data-table
      :columns="columns"
      :data="questions"
      :loading="loading"
      :pagination="false"
      :row-key="rowKey"
      :scroll-x="760"
    />
    <n-pagination
      v-if="total > 0"
      :page="filter.page"
      class="pagination"
      :item-count="total"
      :page-size="10"
      @update:page="$emit('update:page', $event)"
    />
  </div>
</template>

<script setup lang="ts">
/**
 * 课程详情题库面板。
 *
 * :Project: adaptive-edu
 * :File: CourseQuestionsTab.vue
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import type { DataTableColumns } from 'naive-ui'

import type { QuestionRow } from './courseDetailModels'

interface QuestionFilter {
  type: string
  keyword: string
  page: number
}

defineProps<{
  questions: QuestionRow[]
  loading: boolean
  total: number
  filter: QuestionFilter
}>()

defineEmits<{
  'update:type': [type: string]
  'update:keyword': [keyword: string]
  'update:page': [page: number]
  search: []
  'open-full': []
}>()

const questionTypeOptions = [
  { label: '单选题', value: 'single_choice' },
  { label: '多选题', value: 'multiple_choice' },
  { label: '判断题', value: 'true_false' },
  { label: '填空题', value: 'fill_blank' }
]

const columns: DataTableColumns<QuestionRow> = [
  { title: '题目内容', key: 'content', minWidth: 260, ellipsis: { tooltip: true } },
  { title: '类型', key: 'typeName', width: 110 },
  { title: '难度', key: 'difficultyText', width: 90 },
  { title: '知识点', key: 'knowledgePointName', width: 170, ellipsis: { tooltip: true } }
]

/**
 * 表格行 key。
 *
 * :param row: 题目行。
 * :returns: 题目 ID。
 */
function rowKey(row: QuestionRow): string | number {
  return row.id
}
</script>

<style scoped>
.tab-toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 16px;
  flex-wrap: wrap;
}

.type-filter {
  width: 130px;
}

.keyword-filter {
  width: min(220px, 100%);
}

.pagination {
  margin-top: 16px;
  justify-content: flex-end;
}
</style>
