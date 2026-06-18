<template>
  <div>
    <div class="tab-toolbar">
      <n-button type="primary" size="small" @click="$emit('create')">
        <template #icon>
          <AppIcon name="Plus" />
        </template>
        创建班级
      </n-button>
    </div>
    <n-data-table
      :columns="columns"
      :data="classes"
      :loading="loading"
      :pagination="false"
      :row-key="rowKey"
      :scroll-x="640"
    />
  </div>
</template>

<script setup lang="ts">
/**
 * 课程详情班级管理面板。
 *
 * :Project: adaptive-edu
 * :File: CourseClassesTab.vue
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import { h } from 'vue'
import { NButton, NSpace, type DataTableColumns } from 'naive-ui'

import AppIcon from '@/components/common/AppIcon.vue'
import type { ClassRow } from './courseDetailModels'

defineProps<{
  classes: ClassRow[]
  loading: boolean
}>()

const emit = defineEmits<{
  create: []
  view: [row: ClassRow]
  delete: [row: ClassRow]
}>()

const columns: DataTableColumns<ClassRow> = [
  { title: '班级名称', key: 'name', minWidth: 180 },
  { title: '学生数', key: 'studentCount', width: 100 },
  { title: '学期', key: 'semester', width: 150 },
  {
    title: '操作',
    key: 'actions',
    width: 170,
    render(row) {
      return h(NSpace, { size: 6, wrap: false }, {
        default: () => [
          h(NButton, { size: 'small', text: true, type: 'primary', onClick: () => emit('view', row) }, { default: () => '查看详情' }),
          h(NButton, { size: 'small', text: true, type: 'error', onClick: () => emit('delete', row) }, { default: () => '删除' })
        ]
      })
    }
  }
]

/**
 * 表格行 key。
 *
 * :param row: 班级行。
 * :returns: 班级 ID。
 */
function rowKey(row: ClassRow): string | number {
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
