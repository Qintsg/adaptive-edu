<template>
  <div>
    <div class="tab-toolbar">
      <n-button-group>
        <n-button :type="viewMode === 'graph' ? 'primary' : 'default'" size="small" @click="$emit('update:viewMode', 'graph')">图谱视图</n-button>
        <n-button :type="viewMode === 'list' ? 'primary' : 'default'" size="small" @click="$emit('update:viewMode', 'list')">列表视图</n-button>
      </n-button-group>
    </div>
    <div v-if="viewMode === 'graph'" class="graph-container">
      <KnowledgeGraphECharts
        v-if="knowledgePoints.length"
        :data="graphData"
        mode="view"
        :height="500"
        :course-id="courseId ?? undefined"
      />
      <n-empty v-else description="暂无知识图谱数据" />
    </div>
    <n-data-table
      v-else
      :columns="columns"
      :data="knowledgePoints"
      :loading="loading"
      :pagination="false"
      :row-key="rowKey"
      :scroll-x="760"
    />
  </div>
</template>

<script setup lang="ts">
/**
 * 课程详情知识图谱面板。
 *
 * :Project: adaptive-edu
 * :File: CourseKnowledgeTab.vue
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import type { DataTableColumns } from 'naive-ui'

import KnowledgeGraphECharts from '@/components/knowledge/KnowledgeGraphECharts.vue'
import type { Identifier } from '../teacherViewUtils'
import type { KnowledgePointRow } from './courseDetailModels'

defineProps<{
  knowledgePoints: KnowledgePointRow[]
  loading: boolean
  viewMode: 'graph' | 'list'
  graphData: { nodes: unknown[]; edges: unknown[] }
  courseId: Identifier | null
}>()

defineEmits<{
  'update:viewMode': [mode: 'graph' | 'list']
}>()

const columns: DataTableColumns<KnowledgePointRow> = [
  { title: '知识点名称', key: 'name', minWidth: 180 },
  { title: '章节', key: 'chapter', width: 150 },
  { title: '难度', key: 'difficulty', width: 90 },
  { title: '描述', key: 'description', minWidth: 240, ellipsis: { tooltip: true } }
]

/**
 * 表格行 key。
 *
 * :param row: 知识点行。
 * :returns: 知识点 ID。
 */
function rowKey(row: KnowledgePointRow): string | number {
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

.graph-container {
  height: 500px;
  border: 1px solid var(--fl-color-stroke-1);
  border-radius: 8px;
  overflow: hidden;
}
</style>
