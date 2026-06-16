<template>
  <div class="question-list-view">
    <PageHero eyebrow="Content Bank" title="题库管理" description="围绕当前课程维护题目内容、知识点关联、难度与分值，为组卷和阶段测评提供稳定题源。">
      <template #actions>
        <n-button secondary :loading="templateDownloading" @click="downloadTemplate">
          <template #icon>
            <AppIcon name="Download" />
          </template>
          模板
        </n-button>
        <n-button secondary @click="openImportDialog">
          <template #icon>
            <AppIcon name="Upload" />
          </template>
          批量导入
        </n-button>
        <n-button type="primary" @click="openCreateDialog">
          <template #icon>
            <AppIcon name="Plus" />
          </template>
          添加题目
        </n-button>
      </template>
    </PageHero>

    <CourseWorkspaceTabs />

    <SectionCard
      title="题目列表"
      description="筛选当前课程题目，维护题型、难度、分值和知识点关联。"
      :status="questionSectionStatus"
      empty-title="暂无题目"
      empty-description="当前课程还没有匹配题目，可点击右上角添加题目，或使用表格文件批量导入。"
      error-title="题库加载失败"
      error-description="题目列表暂时无法获取，请检查网络后重试。"
      @retry="handleQuestionSearch"
    >
      <template #emptyAction>
        <n-button type="primary" secondary @click="openCreateDialog">添加题目</n-button>
      </template>

      <div class="filter-bar">
        <n-select
          v-model:value="questionFilter.questionType"
          placeholder="题目类型"
          clearable
          :options="questionTypeSelectOptions"
          class="type-filter"
          @update:value="handleQuestionSearch"
        />
        <n-select
          v-model:value="questionFilter.difficulty"
          placeholder="难度"
          clearable
          :options="difficultySelectOptions"
          class="difficulty-filter"
          @update:value="handleQuestionSearch"
        />
        <n-tree-select
          v-model:value="questionFilter.pointId"
          placeholder="知识点"
          clearable
          filterable
          :options="knowledgePointTreeOptions"
          class="point-filter"
          @update:value="handleQuestionSearch"
        />
        <n-input
          v-model:value="questionFilter.keyword"
          placeholder="关键词搜索题干"
          clearable
          class="keyword-filter"
          @keyup.enter="handleQuestionSearch"
        />
        <n-button @click="handleQuestionSearch">搜索</n-button>
      </div>

      <n-data-table
        remote
        :columns="columns"
        :data="questionRecords"
        :loading="loading"
        :pagination="pagination"
        :row-key="rowKey"
        :scroll-x="1120"
      />
    </SectionCard>

    <n-modal
      v-model:show="isQuestionDialogVisible"
      preset="card"
      :title="editingQuestionRecord ? '编辑题目' : '添加题目'"
      :style="{ width: '860px', maxWidth: 'calc(100vw - 32px)' }"
    >
      <n-tabs type="line" animated>
        <n-tab-pane name="edit" tab="编辑">
          <n-form ref="questionFormRef" :model="questionForm" :rules="questionRules" label-placement="top">
            <div class="form-grid">
              <n-form-item label="题目类型" path="questionType">
                <n-select v-model:value="questionForm.questionType" placeholder="请选择类型" :options="questionTypeSelectOptions" />
              </n-form-item>
              <n-form-item label="难度">
                <n-select v-model:value="questionForm.difficultyText" :options="difficultySelectOptions" />
              </n-form-item>
              <n-form-item label="分值">
                <n-input-number v-model:value="questionForm.scoreValue" :min="1" :max="100" :step="1" class="full-control" />
              </n-form-item>
            </div>

            <n-form-item label="题目内容" path="contentText">
              <n-input v-model:value="questionForm.contentText" type="textarea" :rows="4" placeholder="请输入题目内容" />
            </n-form-item>

            <n-form-item v-if="supportsOptions(questionForm.questionType)" label="选项">
              <div class="option-editor">
                <div v-for="(_optionText, optionIndex) in questionForm.optionTextList" :key="optionIndex" class="option-row">
                  <span class="option-label">{{ getOptionLabel(optionIndex) }}</span>
                  <n-input
                    v-model:value="questionForm.optionTextList[optionIndex]"
                    :placeholder="`选项 ${getOptionLabel(optionIndex)}`"
                  />
                  <n-button
                    v-if="questionForm.optionTextList.length > 2"
                    type="error"
                    text
                    @click="removeOption(optionIndex)"
                  >
                    删除
                  </n-button>
                </div>
                <n-button v-if="questionForm.optionTextList.length < 8" secondary type="primary" @click="addOption">添加选项</n-button>
              </div>
            </n-form-item>

            <n-form-item v-if="questionForm.questionType === 'single_choice'" label="正确答案">
              <n-radio-group v-model:value="questionForm.singleAnswer" class="answer-choice-group">
                <n-radio-button
                  v-for="(_optionText, optionIndex) in questionForm.optionTextList"
                  :key="getOptionLabel(optionIndex)"
                  :value="getOptionLabel(optionIndex)"
                >
                  {{ getOptionLabel(optionIndex) }}
                </n-radio-button>
              </n-radio-group>
            </n-form-item>

            <n-form-item v-else-if="questionForm.questionType === 'multiple_choice'" label="正确答案">
              <n-checkbox-group v-model:value="questionForm.multipleAnswerList" class="answer-choice-group">
                <n-checkbox-button
                  v-for="(_optionText, optionIndex) in questionForm.optionTextList"
                  :key="getOptionLabel(optionIndex)"
                  :value="getOptionLabel(optionIndex)"
                >
                  {{ getOptionLabel(optionIndex) }}
                </n-checkbox-button>
              </n-checkbox-group>
            </n-form-item>

            <n-form-item v-else-if="questionForm.questionType === 'true_false'" label="正确答案">
              <n-radio-group v-model:value="questionForm.trueFalseAnswer" class="answer-choice-group">
                <n-radio-button value="true">正确</n-radio-button>
                <n-radio-button value="false">错误</n-radio-button>
              </n-radio-group>
            </n-form-item>

            <n-form-item v-else label="参考答案">
              <n-input v-model:value="questionForm.textAnswer" type="textarea" :rows="3" placeholder="请输入参考答案" />
            </n-form-item>

            <n-form-item label="解析">
              <n-input v-model:value="questionForm.analysisText" type="textarea" :rows="3" placeholder="题目解析" />
            </n-form-item>

            <n-form-item label="关联知识点">
              <n-tree-select
                v-model:value="questionForm.pointIdList"
                multiple
                clearable
                filterable
                cascade
                checkable
                placeholder="请选择知识点"
                :options="knowledgePointTreeOptions"
              />
            </n-form-item>
          </n-form>
        </n-tab-pane>

        <n-tab-pane name="preview" tab="预览">
          <QuestionRenderer
            readonly
            show-answer
            title="教师预览"
            :stem="questionForm.contentText"
            :type="questionForm.questionType"
            :type-label="currentQuestionTypeLabel"
            :type-tag-type="getDifficultyTagType(questionForm.difficultyText)"
            :score="questionForm.scoreValue"
            :options="previewOptions"
            :answer="previewAnswer"
            :analysis="questionForm.analysisText"
          />
        </n-tab-pane>
      </n-tabs>

      <template #footer>
        <div class="modal-footer">
          <n-button @click="closeCreateDialog">取消</n-button>
          <n-button type="primary" :loading="saveLoading" @click="saveQuestion">保存</n-button>
        </div>
      </template>
    </n-modal>

    <n-modal
      v-model:show="importDialogVisible"
      preset="card"
      title="批量导入题库"
      :style="{ width: '880px', maxWidth: 'calc(100vw - 32px)' }"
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
            <div class="upload-zone">
              <AppIcon name="Upload" />
              <strong>{{ importFile ? importFile.name : '上传题库文件' }}</strong>
              <span>支持 JSON、CSV、Excel；先生成服务端校验报告，再确认入库。</span>
            </div>
          </n-upload-dragger>
        </n-upload>

        <div class="import-actions">
          <n-button secondary :loading="templateDownloading" @click="downloadTemplate">下载模板</n-button>
          <n-button secondary :disabled="!importFile" :loading="importSubmitting" @click="previewImport">生成预览</n-button>
          <n-button type="primary" :disabled="!importPreview?.canConfirm" :loading="importSubmitting" @click="confirmImport">
            确认入库
          </n-button>
        </div>

        <div v-if="importPreview" class="import-preview">
          <section class="preview-summary">
            <span>总行数 <strong>{{ importPreview.rowCount }}</strong></span>
            <span>可导入 <strong>{{ importPreview.validCount }}</strong></span>
            <span>重复 <strong>{{ importPreview.duplicateCount }}</strong></span>
            <span>错误 <strong>{{ importPreview.errorCount }}</strong></span>
            <span>预警 <strong>{{ importPreview.warningCount }}</strong></span>
          </section>

          <n-alert v-if="importPreview.rowErrors.length" type="error" :bordered="false">
            共有 {{ importPreview.rowErrors.length }} 条逐行错误，需要修正后重新上传。
          </n-alert>
          <n-alert v-else-if="importPreview.warningCount" type="warning" :bordered="false">
            有 {{ importPreview.warningCount }} 条非阻塞预警，确认入库后未匹配知识点不会自动绑定。
          </n-alert>
          <n-alert v-else-if="importPreview.duplicateCount" type="warning" :bordered="false">
            检测到 {{ importPreview.duplicateCount }} 行重复题干，确认入库时会自动跳过。
          </n-alert>

          <n-data-table
            size="small"
            :columns="importPreviewColumns"
            :data="importPreview.previewRows"
            :pagination="{ pageSize: 6 }"
            :row-key="importPreviewRowKey"
            :scroll-x="820"
          />

          <n-data-table
            v-if="importPreview.rowErrors.length"
            size="small"
            :columns="importErrorColumns"
            :data="importPreview.rowErrors"
            :pagination="{ pageSize: 6 }"
            :row-key="importErrorRowKey"
          />
        </div>
      </div>
    </n-modal>
  </div>
</template>

<script setup lang="ts">
import { computed, h } from 'vue'
import type { DataTableColumns } from 'naive-ui'
import {
  NButton,
  NCheckboxGroup,
  NEllipsis,
  NInput,
  NInputNumber,
  NRadioButton,
  NRadioGroup,
  NSpace,
  NTag,
  NText,
  NTooltip,
  NTreeSelect
} from 'naive-ui'

import AppIcon from '@/components/common/AppIcon.vue'
import PageHero from '@/components/common/PageHero.vue'
import QuestionRenderer from '@/components/question/QuestionRenderer.vue'
import SectionCard, { type SectionCardStatus } from '@/components/common/SectionCard.vue'
import CourseWorkspaceTabs from './course-detail/CourseWorkspaceTabs.vue'
import type { QuestionImportPreviewRow, QuestionImportRowError, QuestionRecord } from './questionListModels'
import { resolveQuestionFormAnswerText } from './questionListModels'
import { useTeacherQuestionList } from './useTeacherQuestionList'

const {
  addOption,
  closeCreateDialog,
  confirmImport,
  deleteQuestion,
  difficultyOptions,
  downloadTemplate,
  editQuestion,
  editingQuestionRecord,
  fileList,
  formatAccuracyText,
  formatScoreText,
  getDifficultyTagType,
  getOptionLabel,
  handleImportFile,
  handleQuestionSearch,
  importDialogVisible,
  importFile,
  importPreview,
  importSubmitting,
  isQuestionDialogVisible,
  knowledgePointTreeOptions,
  loadError,
  loading,
  openCreateDialog,
  openImportDialog,
  pagination,
  previewImport,
  questionFilter,
  questionForm,
  questionFormRef,
  questionRecords,
  questionRules,
  questionTypeOptions,
  removeOption,
  saveLoading,
  saveQuestion,
  supportsOptions,
  templateDownloading
} = useTeacherQuestionList()

const questionSectionStatus = computed<SectionCardStatus>(() => {
  if (loading.value) return 'loading'
  if (loadError.value) return 'error'
  return questionRecords.value.length ? 'ready' : 'empty'
})

const questionTypeSelectOptions = computed(() => questionTypeOptions.map((option) => ({
  label: option.optionLabel,
  value: option.optionValue
})))

const difficultySelectOptions = computed(() => difficultyOptions.map((option) => ({
  label: option.optionLabel,
  value: option.optionValue
})))

const currentQuestionTypeLabel = computed(() => (
  questionTypeOptions.find(option => option.optionValue === questionForm.questionType)?.optionLabel ?? '题目'
))

const previewOptions = computed(() => questionForm.optionTextList
  .map((optionText, optionIndex) => ({
    value: getOptionLabel(optionIndex),
    label: getOptionLabel(optionIndex),
    content: optionText
  }))
  .filter(option => option.content.trim().length > 0)
)

const previewAnswer = computed(() => {
  if (questionForm.questionType === 'multiple_choice') {
    return { answers: [...questionForm.multipleAnswerList] }
  }
  if (questionForm.questionType === 'true_false') {
    return { answer: questionForm.trueFalseAnswer === 'true' ? '正确' : '错误' }
  }
  return { answer: resolveQuestionFormAnswerText(questionForm) }
})

const columns: DataTableColumns<QuestionRecord> = [
  {
    title: '题目内容',
    key: 'contentText',
    minWidth: 300,
    render(row) {
      const previewText = row.contentFullText || row.contentText
      return h(NTooltip, { trigger: 'hover', width: 360 }, {
        trigger: () => h(NEllipsis, { lineClamp: 2 }, { default: () => row.contentText }),
        default: () => previewText
      })
    }
  },
  {
    title: '类型',
    key: 'typeLabel',
    width: 110,
    render(row) {
      return h(NTag, { bordered: false }, { default: () => row.typeLabel })
    }
  },
  {
    title: '难度',
    key: 'difficultyLabel',
    width: 90,
    render(row) {
      return h(NTag, { type: getDifficultyTagType(row.difficultyText), size: 'small', bordered: false }, {
        default: () => row.difficultyLabel
      })
    }
  },
  { title: '知识点', key: 'knowledgePointText', width: 180, ellipsis: { tooltip: true } },
  {
    title: '质量',
    key: 'quality',
    width: 190,
    render(row) {
      return h('div', { class: 'quality-cell' }, [
        h(NText, { depth: 1 }, { default: () => `组卷 ${row.examCount}` }),
        h(NText, { depth: 3 }, { default: () => `作答 ${row.attemptCount} · 正确率 ${formatAccuracyText(row.accuracyRate)}` })
      ])
    }
  },
  {
    title: '分值',
    key: 'scoreValue',
    width: 80,
    render: row => formatScoreText(row.scoreValue)
  },
  {
    title: '操作',
    key: 'actions',
    width: 140,
    fixed: 'right',
    render(row) {
      return h(NSpace, { size: 6, wrap: false }, {
        default: () => [
          h(NButton, { size: 'small', text: true, type: 'primary', onClick: () => editQuestion(row) }, { default: () => '编辑' }),
          h(NButton, { size: 'small', text: true, type: 'error', onClick: () => deleteQuestion(row) }, { default: () => '删除' })
        ]
      })
    }
  }
]

const importPreviewColumns: DataTableColumns<QuestionImportPreviewRow> = [
  { title: '行号', key: 'rowNo', width: 70 },
  { title: '题干', key: 'content', minWidth: 240, ellipsis: { tooltip: true } },
  { title: '题型', key: 'typeLabel', width: 100 },
  { title: '难度', key: 'difficultyLabel', width: 90 },
  { title: '答案', key: 'answer', width: 110, ellipsis: { tooltip: true } },
  { title: '知识点', key: 'knowledgePoints', width: 180, render: row => row.knowledgePoints.join('、') || '-' },
  { title: '预警', key: 'warnings', width: 160, render: row => row.warnings.join('；') || '-' },
  {
    title: '状态',
    key: 'status',
    width: 100,
    render(row) {
      const type = row.status === 'error' ? 'error' : row.status === 'duplicate' ? 'warning' : 'success'
      return h(NTag, { type, size: 'small', bordered: false }, { default: () => row.statusLabel })
    }
  }
]

const importErrorColumns: DataTableColumns<QuestionImportRowError> = [
  { title: '行号', key: 'rowNo', width: 70 },
  { title: '范围', key: 'scope', width: 100 },
  { title: '错误', key: 'message', minWidth: 360 }
]

const rowKey = (row: QuestionRecord) => row.questionId
const importPreviewRowKey = (row: QuestionImportPreviewRow) => row.rowNo
const importErrorRowKey = (row: QuestionImportRowError) => `${row.rowNo}-${row.message}`
</script>

<style scoped src="./QuestionListView.css"></style>
