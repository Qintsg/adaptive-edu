<template>
  <div class="knowledge-manage-view">
    <PageHero
      eyebrow="Knowledge Map"
      title="知识图谱管理"
      description="维护课程知识点、先修结构和批量导入结果，所有结构变更会同步刷新课程 GraphRAG 索引。"
    >
      <template #actions>
        <n-button secondary :loading="templateDownloading" @click="downloadTemplate">
          <template #icon>
            <AppIcon name="Document" />
          </template>
          模板
        </n-button>
        <n-button secondary @click="openImportDialog">
          <template #icon>
            <AppIcon name="Upload" />
          </template>
          导入
        </n-button>
        <n-button secondary @click="exportGraph">
          <template #icon>
            <AppIcon name="Save" />
          </template>
          导出
        </n-button>
        <n-button secondary :loading="indexBuilding" @click="buildRagIndex">
          <template #icon>
            <AppIcon name="DataAnalysis" />
          </template>
          重建索引
        </n-button>
        <n-button type="primary" @click="addPoint">
          <template #icon>
            <AppIcon name="Plus" />
          </template>
          添加知识点
        </n-button>
      </template>
    </PageHero>

    <CourseWorkspaceTabs :course-title="currentCourseName" />

    <section class="knowledge-stats" aria-label="知识图谱统计">
      <div v-for="item in statItems" :key="item.label" class="knowledge-stat">
        <span class="knowledge-stat__label">{{ item.label }}</span>
        <strong class="knowledge-stat__value">{{ item.value }}</strong>
      </div>
    </section>

    <SectionCard
      title="结构维护"
      description="表格用于批量维护和删除确认，图谱用于检查结构邻接并点选节点进入右侧编辑。"
      :status="sectionStatus"
      empty-title="暂无知识点"
      empty-description="当前课程还没有知识点，可添加单个知识点，或先下载模板后批量导入。"
      error-title="知识图谱加载失败"
      error-description="当前课程知识点或关系暂时无法获取，请检查网络后重试。"
      @retry="loadAll"
    >
      <template #emptyAction>
        <n-space>
          <n-button type="primary" secondary @click="addPoint">添加知识点</n-button>
          <n-button secondary @click="openImportDialog">批量导入</n-button>
        </n-space>
      </template>

      <div class="knowledge-toolbar">
        <n-segmented v-model:value="viewMode" :options="viewOptions" class="view-switch" />
        <n-input
          v-model:value="tableFilters.keyword"
          clearable
          placeholder="搜索名称、描述、标签"
          class="keyword-input"
        >
          <template #prefix>
            <AppIcon name="Search" />
          </template>
        </n-input>
        <n-select
          v-model:value="tableFilters.chapter"
          clearable
          placeholder="全部章节"
          :options="chapterSelectOptions"
          class="chapter-select"
        />
        <n-button secondary :disabled="!pointSelection.length" @click="bulkDeletePoints">
          <template #icon>
            <AppIcon name="Delete" />
          </template>
          批量删除
        </n-button>
        <n-button secondary @click="addRelation">
          <template #icon>
            <AppIcon name="Link" />
          </template>
          添加关系
        </n-button>
        <n-button quaternary :loading="loading" @click="loadAll">
          <template #icon>
            <AppIcon name="ArrowSync" />
          </template>
        </n-button>
      </div>

      <div v-if="viewMode === 'table'" class="table-view">
        <n-data-table
          v-model:checked-row-keys="pointSelection"
          :columns="pointColumns"
          :data="pointTableRows"
          :loading="loading"
          :pagination="pointPagination"
          :row-key="pointRowKey"
          :scroll-x="980"
          size="small"
        />

        <div class="relation-panel">
          <div class="relation-panel__header">
            <div>
              <h3>关系明细</h3>
              <p>维护先修、包含和相关关系，先修关系会进行前端预检和后端环路校验。</p>
            </div>
            <n-button secondary @click="addRelation">新增关系</n-button>
          </div>
          <n-data-table
            :columns="relationColumns"
            :data="relationTableRows"
            :loading="loading"
            :pagination="relationPagination"
            :row-key="relationRowKey"
            :scroll-x="760"
            size="small"
          />
        </div>
      </div>

      <div v-else class="graph-view">
        <KnowledgeGraphECharts
          :data="graphData"
          mode="view"
          :height="620"
          :show-drawer="false"
          :course-id="currentCourseId"
          @node-click="handleGraphNodeClick"
        />
        <aside class="graph-side">
          <h3>图谱编辑入口</h3>
          <p>图谱层保持只读，点击节点会打开右侧知识点抽屉；新增连线请使用关系表单，避免本地假保存。</p>
          <n-space vertical size="small">
            <n-button type="primary" secondary block @click="addPoint">添加节点</n-button>
            <n-button secondary block @click="addRelation">添加关系</n-button>
            <n-button secondary block :loading="indexBuilding" @click="buildRagIndex">重建 GraphRAG 索引</n-button>
          </n-space>
        </aside>
      </div>
    </SectionCard>

    <n-drawer v-model:show="pointDialogVisible" width="460" display-directive="if">
      <n-drawer-content :title="selectedPoint ? '编辑知识点' : '添加知识点'" closable>
        <n-form ref="pointFormRef" :model="pointForm" :rules="pointFormRules" label-placement="top">
          <n-form-item label="知识点名称" path="pointName">
            <n-input v-model:value="pointForm.pointName" placeholder="请输入知识点名称" />
          </n-form-item>
          <n-form-item label="所属章节" path="chapterText">
            <n-select
              v-model:value="pointForm.chapterText"
              filterable
              tag
              placeholder="选择或输入章节"
              :options="chapterSelectOptions"
            />
          </n-form-item>
          <n-form-item label="描述">
            <n-input v-model:value="pointForm.descriptionText" type="textarea" :autosize="{ minRows: 3, maxRows: 6 }" />
          </n-form-item>
          <div class="drawer-grid">
            <n-form-item label="类型">
              <n-select v-model:value="pointForm.pointTypeText" :options="pointTypeOptions" />
            </n-form-item>
            <n-form-item label="层级">
              <n-input-number v-model:value="levelValue" :min="1" :max="7" class="full-control" />
            </n-form-item>
          </div>
          <n-form-item label="标签">
            <n-input v-model:value="pointForm.tagsText" placeholder="多个标签用分号分隔" />
          </n-form-item>
          <div class="drawer-grid">
            <n-form-item label="认知维度">
              <n-input v-model:value="pointForm.cognitiveDimensionText" placeholder="理解 / 应用 / 分析" />
            </n-form-item>
            <n-form-item label="知识分类">
              <n-input v-model:value="pointForm.categoryText" placeholder="概念性 / 程序性" />
            </n-form-item>
          </div>
          <n-form-item label="教学目标">
            <n-input v-model:value="pointForm.teachingGoalText" type="textarea" :autosize="{ minRows: 2, maxRows: 4 }" />
          </n-form-item>
        </n-form>
        <template #footer>
          <div class="drawer-footer">
            <n-button @click="closePointDialog">取消</n-button>
            <n-button type="primary" @click="submitPointForm">保存知识点</n-button>
          </div>
        </template>
      </n-drawer-content>
    </n-drawer>

    <n-drawer v-model:show="relationDialogVisible" width="420" display-directive="if">
      <n-drawer-content :title="selectedRelation ? '编辑关系' : '添加关系'" closable>
        <n-form ref="relationFormRef" :model="relationForm" :rules="relationFormRules" label-placement="top">
          <n-form-item label="起点知识点" path="fromPointId">
            <n-select
              v-model:value="relationForm.fromPointId"
              filterable
              placeholder="选择起点"
              :options="pointSelectOptions"
            />
          </n-form-item>
          <n-form-item label="关系类型" path="relationTypeText">
            <n-select v-model:value="relationForm.relationTypeText" :options="relationTypeOptions" />
          </n-form-item>
          <n-form-item label="终点知识点" path="toPointId">
            <n-select
              v-model:value="relationForm.toPointId"
              filterable
              placeholder="选择终点"
              :options="pointSelectOptions"
            />
          </n-form-item>
          <n-alert type="info" :bordered="false">
            先修关系用于路径推荐，会阻止自引用和环路；包含、相关关系用于结构解释与检索增强。
          </n-alert>
        </n-form>
        <template #footer>
          <div class="drawer-footer">
            <n-button @click="closeRelationDialog">取消</n-button>
            <n-button type="primary" @click="submitRelationForm">保存关系</n-button>
          </div>
        </template>
      </n-drawer-content>
    </n-drawer>

    <n-modal
      v-model:show="importDialogVisible"
      preset="card"
      title="批量导入知识图谱"
      :style="{ width: '860px', maxWidth: 'calc(100vw - 32px)' }"
    >
      <div class="import-panel">
        <n-upload
          v-model:file-list="fileList"
          :default-upload="false"
          :max="1"
          accept=".json,.csv,.xlsx,.xls"
          @change="handleImportFile"
        >
          <n-upload-dragger>
            <div class="upload-copy">
              <AppIcon name="Upload" :size="28" />
              <strong>选择 JSON、CSV 或 Excel 文件</strong>
              <span>先生成预览和逐行校验报告，确认后才会写入课程知识图谱。</span>
            </div>
          </n-upload-dragger>
        </n-upload>

        <n-space>
          <n-button secondary :disabled="!importFile" :loading="importSubmitting" @click="previewImport">生成预览</n-button>
          <n-button type="primary" :disabled="!canConfirmImport" :loading="importSubmitting" @click="confirmImport">
            确认入库
          </n-button>
        </n-space>

        <div v-if="importPreview" class="import-preview">
          <section class="preview-summary">
            <span>知识点 <strong>{{ importPreview.nodeCount }}</strong></span>
            <span>关系 <strong>{{ importPreview.edgeCount }}</strong></span>
            <span>章节 <strong>{{ importPreview.chapterCount }}</strong></span>
            <span>类型 <strong>{{ importPreview.relationTypes.join('、') || '-' }}</strong></span>
          </section>

          <n-alert v-if="importPreview.duplicateNames.length" type="warning" :bordered="false">
            检测到同名知识点：{{ importPreview.duplicateNames.join('、') }}。确认入库会新增同名节点，请核对后继续。
          </n-alert>
          <n-alert v-if="importPreview.rowErrors.length" type="error" :bordered="false">
            共有 {{ importPreview.rowErrors.length }} 条校验错误，需要修正后重新上传。
          </n-alert>

          <n-data-table
            :columns="importPreviewColumns"
            :data="importPreview.previewRows"
            :pagination="{ pageSize: 5 }"
            :scroll-x="760"
            size="small"
          />
          <n-data-table
            v-if="importPreview.rowErrors.length"
            :columns="importErrorColumns"
            :data="importPreview.rowErrors"
            :pagination="{ pageSize: 5 }"
            :scroll-x="620"
            size="small"
          />
        </div>
      </div>
    </n-modal>
  </div>
</template>

<script setup lang="ts">
/**
 * 教师端知识图谱管理页。
 *
 * :Project: adaptive-edu
 * :File: KnowledgeManageView.vue
 * :Author: Qintsg
 * :Date: 2026-06-16
 */
import { computed, h } from 'vue'
import type { DataTableColumns } from 'naive-ui'
import { NButton, NSpace, NTag, NText } from 'naive-ui'

import AppIcon from '@/components/common/AppIcon.vue'
import KnowledgeGraphECharts from '@/components/knowledge/KnowledgeGraphECharts.vue'
import PageHero from '@/components/common/PageHero.vue'
import SectionCard, { type SectionCardStatus } from '@/components/common/SectionCard.vue'
import CourseWorkspaceTabs from './course-detail/CourseWorkspaceTabs.vue'
import {
  getRelationLabel,
  type KnowledgeGraphTableRow,
  type KnowledgeImportPreviewRow,
  type KnowledgeImportRowError,
  type KnowledgeRelationTableRow
} from './knowledgeManageModels'
import { useTeacherKnowledgeManage } from './useTeacherKnowledgeManage'

const {
  addPoint,
  addRelation,
  buildRagIndex,
  bulkDeletePoints,
  chapterSelectOptions,
  closePointDialog,
  closeRelationDialog,
  confirmImport,
  currentCourseId,
  currentCourseName,
  deletePoint,
  deleteRelation,
  downloadTemplate,
  editPoint,
  editRelation,
  exportGraph,
  fileList,
  graphData,
  handleGraphNodeClick,
  handleImportFile,
  importDialogVisible,
  importFile,
  importPreview,
  importSubmitting,
  indexBuilding,
  knowledgePointRows,
  knowledgeRelationRows,
  knowledgeStatistics,
  loadAll,
  loadError,
  loading,
  openImportDialog,
  pointDialogVisible,
  pointForm,
  pointFormRef,
  pointFormRules,
  pointPagination,
  pointSelectOptions,
  pointSelection,
  pointTableRows,
  previewImport,
  relationDialogVisible,
  relationForm,
  relationFormRef,
  relationFormRules,
  relationPagination,
  relationTableRows,
  relationTypeOptions,
  selectedPoint,
  selectedRelation,
  submitPointForm,
  submitRelationForm,
  tableFilters,
  templateDownloading,
  viewMode
} = useTeacherKnowledgeManage()

const viewOptions = [
  { label: '表格', value: 'table' },
  { label: '图谱', value: 'graph' }
]

const pointTypeOptions = [
  { label: '知识点', value: 'knowledge' },
  { label: '技能', value: 'skill' },
  { label: '概念', value: 'concept' }
]

const levelValue = computed({
  get: () => Number(pointForm.levelText) || 1,
  set: (value: number | null) => {
    pointForm.levelText = String(value ?? 1)
  }
})

const sectionStatus = computed<SectionCardStatus>(() => {
  if (loading.value) return 'loading'
  if (loadError.value) return 'error'
  return knowledgePointRows.value.length || knowledgeRelationRows.value.length ? 'ready' : 'empty'
})

const statItems = computed(() => [
  { label: '知识点', value: knowledgeStatistics.value.pointCount },
  { label: '关系', value: knowledgeStatistics.value.relationCount },
  { label: '章节', value: knowledgeStatistics.value.chapterCount },
  { label: '孤立点', value: knowledgeStatistics.value.isolatedCount }
])

const canConfirmImport = computed(() => Boolean(importFile.value && importPreview.value?.canConfirm))

function getRelationTagType(relationType: string): 'default' | 'info' | 'success' | 'warning' | 'error' {
  if (relationType === 'prerequisite') return 'warning'
  if (relationType === 'includes' || relationType === 'part_of') return 'info'
  if (relationType === 'related') return 'success'
  return 'default'
}

const pointColumns: DataTableColumns<KnowledgeGraphTableRow> = [
  { type: 'selection', width: 48 },
  {
    title: '知识点',
    key: 'pointName',
    minWidth: 240,
    render(row) {
      return h('div', { class: 'point-cell' }, [
        h(NText, { strong: true }, { default: () => row.pointName }),
        h('span', { class: 'point-cell__desc' }, row.descriptionText || '暂无描述')
      ])
    }
  },
  { title: '章节', key: 'chapterText', width: 170, ellipsis: { tooltip: true } },
  {
    title: '类型',
    key: 'pointTypeText',
    width: 100,
    render(row) {
      return h(NTag, { size: 'small', bordered: false }, { default: () => row.pointTypeText || 'knowledge' })
    }
  },
  {
    title: '关联',
    key: 'relationCount',
    width: 150,
    render(row) {
      return `${row.incomingCount} 入 / ${row.outgoingCount} 出`
    }
  },
  { title: '标签', key: 'tagsText', minWidth: 140, ellipsis: { tooltip: true } },
  {
    title: '操作',
    key: 'actions',
    width: 150,
    fixed: 'right',
    render(row) {
      return h(NSpace, { size: 6, wrap: false }, {
        default: () => [
          h(NButton, { size: 'small', text: true, type: 'primary', onClick: () => editPoint(row) }, { default: () => '编辑' }),
          h(NButton, { size: 'small', text: true, type: 'error', onClick: () => deletePoint(row) }, { default: () => '删除' })
        ]
      })
    }
  }
]

const relationColumns: DataTableColumns<KnowledgeRelationTableRow> = [
  { title: '起点', key: 'fromPointName', minWidth: 180, ellipsis: { tooltip: true } },
  {
    title: '关系',
    key: 'relationLabel',
    width: 120,
    render(row) {
      return h(NTag, { size: 'small', bordered: false, type: getRelationTagType(row.relationTypeText) }, {
        default: () => row.relationLabel || getRelationLabel(row.relationTypeText)
      })
    }
  },
  { title: '终点', key: 'toPointName', minWidth: 180, ellipsis: { tooltip: true } },
  {
    title: '操作',
    key: 'actions',
    width: 150,
    fixed: 'right',
    render(row) {
      return h(NSpace, { size: 6, wrap: false }, {
        default: () => [
          h(NButton, { size: 'small', text: true, type: 'primary', onClick: () => editRelation(row) }, { default: () => '编辑' }),
          h(NButton, { size: 'small', text: true, type: 'error', onClick: () => deleteRelation(row) }, { default: () => '删除' })
        ]
      })
    }
  }
]

const importPreviewColumns: DataTableColumns<KnowledgeImportPreviewRow> = [
  { title: '行号', key: 'rowNo', width: 80 },
  { title: '知识点', key: 'pointName', minWidth: 160, ellipsis: { tooltip: true } },
  { title: '章节', key: 'chapter', width: 160, ellipsis: { tooltip: true } },
  { title: '入边', key: 'incomingRelations', width: 80 },
  { title: '出边', key: 'outgoingRelations', width: 80 },
  { title: '关系类型', key: 'relationTypes', minWidth: 120, ellipsis: { tooltip: true } }
]

const importErrorColumns: DataTableColumns<KnowledgeImportRowError> = [
  { title: '行号', key: 'rowNo', width: 80 },
  { title: '范围', key: 'scope', width: 100 },
  { title: '错误', key: 'message', minWidth: 360, ellipsis: { tooltip: true } }
]

const pointRowKey = (row: KnowledgeGraphTableRow) => row.pointId
const relationRowKey = (row: KnowledgeRelationTableRow) => row.relationId
</script>

<style scoped src="./KnowledgeManageView.css"></style>
