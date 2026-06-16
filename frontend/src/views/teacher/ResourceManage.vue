<template>
  <div class="resource-manage">
    <PageHero eyebrow="Resource Library" title="资源库管理" description="维护课程视频、文档与外部链接资源，并将资源精确挂接到知识点和课程上下文中。">
      <template #actions>
        <n-button type="primary" @click="showCreateDialog">
          <template #icon>
            <AppIcon name="Plus" />
          </template>
          新增资源
        </n-button>
        <n-button @click="showImportDialog">
          <template #icon>
            <AppIcon name="Upload" />
          </template>
          批量上传
        </n-button>
      </template>
    </PageHero>

    <CourseWorkspaceTabs />

    <section class="rag-status-panel" aria-label="GraphRAG 索引状态">
      <div class="rag-status-panel__main">
        <n-tag :type="ragStatusSummary?.tagType || 'default'" size="large" round :bordered="false">
          {{ ragStatusSummary?.stateLabel || '状态未知' }}
        </n-tag>
        <div class="rag-status-copy">
          <strong>GraphRAG 索引</strong>
          <span>
            {{ ragStatusSummary?.staleReason || (ragStatusSummary?.indexedAtText ? `最近索引：${formatTime(ragStatusSummary.indexedAtText)}` : '当前课程暂无索引时间') }}
          </span>
        </div>
      </div>
      <div class="rag-status-metrics">
        <span>资源 {{ ragStatusSummary?.resourceCount ?? 0 }}</span>
        <span>已覆盖 {{ ragStatusSummary?.resourceIndexedCount ?? 0 }}</span>
        <span>文档 {{ ragStatusSummary?.documentCount ?? 0 }}</span>
      </div>
      <n-space class="rag-status-actions" :size="8">
        <n-button secondary :loading="ragStatusLoading" @click="refreshRagStatus">
          <template #icon>
            <AppIcon name="ArrowSync" />
          </template>
        </n-button>
        <n-button type="primary" secondary :loading="ragRebuilding" @click="rebuildRagIndex">
          <template #icon>
            <AppIcon name="DataAnalysis" />
          </template>
          重建索引
        </n-button>
      </n-space>
    </section>

    <n-card class="filter-card">
      <n-form :model="resourceSearchForm" label-placement="left" :show-feedback="false">
        <n-space align="center" wrap>
          <n-form-item label="资源名称">
            <n-input v-model:value="resourceSearchForm.titleKeyword" placeholder="搜索资源名称" clearable class="filter-input" />
          </n-form-item>
          <n-form-item label="资源类型">
            <n-select
              v-model:value="resourceSearchForm.resourceType"
              placeholder="全部"
              clearable
              :options="resourceTypeSelectOptions"
              class="filter-select"
            />
          </n-form-item>
          <n-form-item label="关联知识点">
            <n-select
              v-model:value="resourceSearchForm.pointId"
              placeholder="全部"
              clearable
              :options="knowledgePointSelectOptions"
              class="filter-select"
              filterable
            />
          </n-form-item>
          <n-form-item>
            <n-button type="primary" @click="handleSearch">搜索</n-button>
            <n-button @click="resetSearch">重置</n-button>
          </n-form-item>
        </n-space>
      </n-form>
    </n-card>

    <n-card class="list-card">
      <n-data-table
        remote
        :columns="columns"
        :data="resourceRecords"
        :loading="loading || resourceTable.loading.value"
        :pagination="resourceTable.pagination.value"
        :row-key="rowKey"
        :scroll-x="920"
      />
    </n-card>

    <n-modal
      v-model:show="isResourceDialogVisible"
      preset="card"
      :title="isEditingResource ? '编辑资源' : '新增资源'"
      :style="{ width: '520px', maxWidth: 'calc(100vw - 32px)' }"
    >
      <n-form ref="formRef" :model="resourceForm" :rules="formRules" label-placement="top">
        <n-form-item label="资源名称" path="titleText">
          <n-input v-model:value="resourceForm.titleText" placeholder="请输入资源名称" />
        </n-form-item>
        <n-form-item label="资源类型" path="resourceType">
          <n-select v-model:value="resourceForm.resourceType" placeholder="请选择类型" :options="resourceTypeSelectOptions" />
        </n-form-item>
        <n-form-item label="关联知识点" path="pointId">
          <n-select
            v-model:value="resourceForm.pointId"
            placeholder="请选择知识点"
            :options="knowledgePointSelectOptions"
            filterable
          />
        </n-form-item>
        <n-form-item v-if="resourceForm.resourceType === 'link'" label="链接地址" path="linkUrl">
          <n-input v-model:value="resourceForm.linkUrl" placeholder="请输入链接地址" />
        </n-form-item>
        <n-form-item v-else label="上传文件" path="fileObject">
          <n-upload
            :default-upload="false"
            :max="1"
            :file-list="fileList"
            :accept="getAcceptTypes(resourceForm.resourceType)"
            :on-before-upload="beforeFileUpload"
            @change="handleFileChange"
            @update:file-list="fileList = $event"
          >
            <n-button type="primary">选择文件</n-button>
            <template #tip>
              <n-text depth="3">{{ getUploadTipText(resourceForm.resourceType) }}</n-text>
            </template>
          </n-upload>
        </n-form-item>
        <n-form-item label="描述">
          <n-input v-model:value="resourceForm.descriptionText" type="textarea" :rows="3" placeholder="请输入资源描述" />
        </n-form-item>
      </n-form>
      <template #footer>
        <div class="modal-footer">
          <n-button @click="isResourceDialogVisible = false">取消</n-button>
          <n-button type="primary" :loading="submitting" @click="submitForm">确定</n-button>
        </div>
      </template>
    </n-modal>

    <n-modal
      v-model:show="importDialogVisible"
      preset="card"
      title="批量上传资源"
      :style="{ width: '760px', maxWidth: 'calc(100vw - 32px)' }"
    >
      <div class="upload-queue-panel">
        <div class="upload-queue-controls">
          <n-select v-model:value="uploadQueueResourceType" :options="uploadTypeOptions" class="upload-type-select" />
          <n-text depth="3">{{ getUploadTipText(uploadQueueResourceType) }}</n-text>
        </div>
        <n-upload
          v-model:file-list="uploadQueueFileList"
          multiple
          directory-dnd
          :default-upload="false"
          :accept="getAcceptTypes(uploadQueueResourceType)"
          @change="handleImportFile"
        >
          <n-upload-dragger>
            <div class="upload-icon">
              <AppIcon name="Upload" :size="34" />
            </div>
            <n-text>拖拽多个资源文件到此处，或点击选择</n-text>
            <n-p depth="3">每个文件独立上传，失败后可单独重试。</n-p>
          </n-upload-dragger>
        </n-upload>

        <div class="upload-queue-header">
          <n-text strong>{{ uploadQueueSummary }}</n-text>
        </div>
        <div v-if="uploadQueue.length" class="upload-queue-list">
          <div v-for="queueItem in uploadQueue" :key="queueItem.queueId" class="upload-queue-item">
            <div class="upload-queue-item__main">
              <n-input v-model:value="queueItem.titleText" size="small" placeholder="资源标题" />
              <n-select
                v-model:value="queueItem.pointId"
                size="small"
                filterable
                placeholder="绑定知识点"
                :options="knowledgePointSelectOptions"
              />
              <span class="upload-queue-item__file">{{ queueItem.fileName }}</span>
            </div>
            <div class="upload-queue-item__status">
              <n-progress
                type="line"
                :percentage="queueItem.progressPercent"
                :show-indicator="false"
                :status="queueItem.status === 'failed' ? 'error' : queueItem.status === 'success' ? 'success' : 'default'"
              />
              <n-tag
                size="small"
                :type="queueItem.status === 'failed' ? 'error' : queueItem.status === 'success' ? 'success' : queueItem.status === 'uploading' ? 'info' : 'default'"
                :bordered="false"
              >
                {{ queueItem.statusLabel }}
              </n-tag>
              <n-button v-if="queueItem.status === 'failed'" size="small" text type="primary" @click="retryUploadQueueItem(queueItem)">
                重试
              </n-button>
              <n-button size="small" text type="error" :disabled="queueItem.status === 'uploading'" @click="removeUploadQueueItem(queueItem)">
                移除
              </n-button>
            </div>
            <n-text v-if="queueItem.errorMessage" class="upload-queue-item__error" depth="3">
              {{ queueItem.errorMessage }}
            </n-text>
          </div>
        </div>
      </div>
      <template #footer>
        <div class="modal-footer">
          <n-button @click="importDialogVisible = false">取消</n-button>
          <n-button type="primary" :loading="importing" :disabled="!uploadQueue.length" @click="submitImport">开始上传</n-button>
        </div>
      </template>
    </n-modal>
  </div>
</template>

<script setup lang="ts">
/**
 * 教师端资源管理页。
 *
 * :Project: adaptive-edu
 * :File: ResourceManage.vue
 * :Author: Qintsg
 * :Date: 2026-06-16
 */
import { computed, h } from 'vue'
import type { DataTableColumns } from 'naive-ui'
import { NButton, NSpace, NTag, NTooltip } from 'naive-ui'

import AppIcon from '@/components/common/AppIcon.vue'
import PageHero from '@/components/common/PageHero.vue'
import CourseWorkspaceTabs from './course-detail/CourseWorkspaceTabs.vue'
import type { ResourceRecord } from './resourceManageModels'
import { useTeacherResourceManage } from './useTeacherResourceManage'

const {
  beforeFileUpload,
  deleteResource,
  editResource,
  fileList,
  formRef,
  formRules,
  formatTime,
  getAcceptTypes,
  getUploadTipText,
  handleFileChange,
  handleImportFile,
  handleSearch,
  refreshRagStatus,
  rebuildRagIndex,
  removeUploadQueueItem,
  retryUploadQueueItem,
  importDialogVisible,
  importing,
  isEditingResource,
  isResourceDialogVisible,
  knowledgePointOptions,
  loading,
  previewResource,
  ragRebuilding,
  ragStatusLoading,
  ragStatusSummary,
  resetSearch,
  resourceForm,
  resourceRecords,
  resourceSearchForm,
  resourceTable,
  resourceTypeOptions,
  uploadQueue,
  uploadQueueFileList,
  uploadQueueResourceType,
  uploadQueueSummary,
  showCreateDialog,
  showImportDialog,
  submitForm,
  submitImport,
  submitting
} = useTeacherResourceManage()

const resourceTypeSelectOptions = computed(() => resourceTypeOptions.map((option) => ({
  label: option.optionLabel,
  value: option.optionValue
})))

const knowledgePointSelectOptions = computed(() => knowledgePointOptions.value.map((point) => ({
  label: point.pointName,
  value: point.pointId
})))

const uploadTypeOptions = computed(() => resourceTypeOptions
  .filter((option) => option.optionValue !== 'link')
  .map((option) => ({
    label: option.optionLabel,
    value: option.optionValue
  }))
)

const columns: DataTableColumns<ResourceRecord> = [
  { title: '资源名称', key: 'titleText', minWidth: 220, ellipsis: { tooltip: true } },
  {
    title: '类型',
    key: 'typeLabel',
    width: 110,
    render(row) {
      return h(NTag, { type: row.typeTagType, bordered: false }, { default: () => row.typeLabel })
    }
  },
  { title: '关联知识点', key: 'pointNameText', width: 170, ellipsis: { tooltip: true } },
  {
    title: 'RAG 状态',
    key: 'ragState',
    width: 130,
    render(row) {
      return h(NTooltip, { trigger: 'hover' }, {
        trigger: () => h(NTag, { type: row.ragTagType, size: 'small', bordered: false }, { default: () => row.ragLabel }),
        default: () => row.ragReason || row.processingMessage || '暂无更多说明'
      })
    }
  },
  {
    title: '上传时间',
    key: 'createdAtText',
    width: 160,
    render: row => formatTime(row.createdAtText)
  },
  {
    title: '操作',
    key: 'actions',
    width: 180,
    fixed: 'right',
    render(row) {
      return h(NSpace, { size: 6, wrap: false }, {
        default: () => [
          h(NButton, { size: 'small', text: true, type: 'primary', onClick: () => editResource(row) }, { default: () => '编辑' }),
          h(NButton, { size: 'small', text: true, type: 'primary', onClick: () => previewResource(row) }, { default: () => '预览' }),
          h(NButton, { size: 'small', text: true, type: 'error', onClick: () => deleteResource(row) }, { default: () => '删除' })
        ]
      })
    }
  }
]

const rowKey = (row: ResourceRecord) => row.resourceId
</script>

<style scoped src="./ResourceManage.css"></style>
