<template>
  <div>
    <div class="tab-toolbar">
      <n-button type="primary" size="small" @click="$emit('open-full')">前往完整作业管理</n-button>
    </div>
    <n-data-table
      :columns="columns"
      :data="exams"
      :loading="loading"
      :pagination="false"
      :row-key="rowKey"
      :scroll-x="700"
    />
  </div>
</template>

<script setup lang="ts">
/**
 * 课程详情作业面板。
 *
 * :Project: adaptive-edu
 * :File: CourseExamsTab.vue
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import { h } from 'vue'
import { NButton, NTag, type DataTableColumns } from 'naive-ui'

import type { ExamRow } from './courseDetailModels'

defineProps<{
  exams: ExamRow[]
  loading: boolean
}>()

const emit = defineEmits<{
  'open-full': []
}>()

const columns: DataTableColumns<ExamRow> = [
  { title: '作业名称', key: 'title', minWidth: 180, ellipsis: { tooltip: true } },
  { title: '类型', key: 'examType', width: 120 },
  { title: '总分', key: 'totalScore', width: 80 },
  {
    title: '状态',
    key: 'statusText',
    width: 110,
    render(row) {
      return h(NTag, { type: row.statusTagType, size: 'small', bordered: false }, { default: () => row.statusText })
    }
  },
  {
    title: '操作',
    key: 'actions',
    width: 100,
    render() {
      return h(NButton, { size: 'small', text: true, type: 'primary', onClick: () => emitOpenFull() }, { default: () => '管理' })
    }
  }
]

/**
 * 打开完整作业管理。
 *
 * :returns: 无返回值。
 */
function emitOpenFull(): void {
  emit('open-full')
}

/**
 * 表格行 key。
 *
 * :param row: 作业行。
 * :returns: 作业 ID。
 */
function rowKey(row: ExamRow): string | number {
  return row.id
}
</script>

<style scoped>
.tab-toolbar {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 16px;
}
</style>
