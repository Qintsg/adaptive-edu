<template>
  <div class="exam-manage-view">
    <PageHero eyebrow="Assessment" title="作业管理" description="从当前课程题库快速组卷、发布到班级，并跟踪作业状态、批改进度与成绩分析。">
      <template #actions>
        <n-button type="primary" @click="openCreateDialog">
          <template #icon>
            <AppIcon name="Plus" />
          </template>
          创建作业
        </n-button>
      </template>
    </PageHero>

    <CourseWorkspaceTabs />

    <n-tabs v-model:value="activeTab" animated type="line" class="exam-tabs">
      <n-tab-pane name="list" tab="作业列表">
        <section class="exam-panel">
          <n-data-table
            remote
            :columns="examColumns"
            :data="exams"
            :loading="loading"
            :pagination="false"
            :row-key="examRowKey"
            :scroll-x="1180"
          />

          <n-pagination
            v-model:page="pagination.page"
            v-model:page-size="pagination.pageSize"
            class="pagination"
            :item-count="examTotal"
            :page-sizes="[10, 20, 50]"
            show-size-picker
            @update:page="loadExams"
            @update:page-size="loadExams"
          />
        </section>
      </n-tab-pane>

      <n-tab-pane name="grading" tab="批改工作台">
        <section class="exam-action-list">
          <article v-for="exam in gradableExams" :key="exam.id" class="exam-action-item">
            <div>
              <n-tag size="small" :type="exam.statusTagType" :bordered="false">{{ exam.statusText }}</n-tag>
              <h3>{{ exam.title }}</h3>
              <p>{{ exam.examTypeText }} · {{ exam.submissionCount }} 份提交 · {{ exam.totalScore }} 分</p>
            </div>
            <n-button type="primary" secondary :disabled="!exam.submissionCount" @click="openGradingWorkbench(exam)">
              <template #icon>
                <AppIcon name="Edit" />
              </template>
              批改
            </n-button>
          </article>
          <n-empty v-if="!gradableExams.length" description="暂无可批改作业" />
        </section>
      </n-tab-pane>

      <n-tab-pane name="analysis" tab="成绩分析">
        <section class="exam-action-list">
          <article v-for="exam in analyzableExams" :key="exam.id" class="exam-action-item">
            <div>
              <n-tag size="small" :type="exam.statusTagType" :bordered="false">{{ exam.statusText }}</n-tag>
              <h3>{{ exam.title }}</h3>
              <p>{{ exam.submissionCount }} 份提交 · 及格分 {{ exam.passScore }} · 截止 {{ exam.endTimeText }}</p>
            </div>
            <n-button type="primary" secondary :disabled="!exam.submissionCount" @click="openAnalysisDialog(exam)">
              <template #icon>
                <AppIcon name="DataAnalysis" />
              </template>
              分析
            </n-button>
          </article>
          <n-empty v-if="!analyzableExams.length" description="暂无可分析作业" />
        </section>
      </n-tab-pane>
    </n-tabs>

    <n-modal
      v-model:show="showCreateDialog"
      preset="card"
      :title="createDialogTitle"
      :style="{ width: '920px', maxWidth: 'calc(100vw - 32px)' }"
    >
      <n-steps :current="createStep" size="small" class="create-steps">
        <n-step title="基本信息" />
        <n-step title="选题" />
        <n-step title="设置" />
        <n-step title="发布" />
      </n-steps>

      <n-form ref="examFormRef" :model="createForm" :rules="examRules" label-placement="top">
        <div v-show="createStep === 1" class="wizard-pane">
          <n-grid :cols="2" :x-gap="16" responsive="screen">
            <n-form-item-gi label="作业名称" path="title">
              <n-input v-model:value="createForm.title" placeholder="请输入作业名称" />
            </n-form-item-gi>
            <n-form-item-gi label="作业类型" path="exam_type">
              <n-select v-model:value="createForm.exam_type" placeholder="请选择类型" :options="examTypeOptions" />
            </n-form-item-gi>
          </n-grid>
          <n-form-item label="作业说明">
            <n-input v-model:value="createForm.description" type="textarea" placeholder="请输入作业说明" />
          </n-form-item>
        </div>

        <div v-show="createStep === 2" class="wizard-pane">
          <div class="question-toolbar">
            <n-input v-model:value="questionSearchKeyword" placeholder="按题干关键词筛选题目" clearable />
            <n-select v-model:value="randomQuestionType" placeholder="题型" clearable :options="questionTypeOptions" />
            <n-input-number v-model:value="randomPickCount" :min="1" :max="50" />
            <n-button secondary @click="randomSelectQuestions">
              <template #icon>
                <AppIcon name="Sparkle" />
              </template>
              随机抽题
            </n-button>
          </div>
          <n-form-item label="选择题目" path="questions">
            <n-select
              v-model:value="createForm.questions"
              multiple
              filterable
              collapse-tags
              collapse-tags-tooltip
              placeholder="请选择题目"
              :options="questionSelectOptions"
            />
          </n-form-item>
          <div class="question-selection-summary">
            <span>已选择 {{ createForm.questions.length }} 道题目</span>
            <n-button type="primary" text @click="createForm.questions = []">清空已选</n-button>
          </div>
          <div v-if="selectedQuestionPreview.length" class="question-preview-list">
            <div v-for="questionItem in selectedQuestionPreview.slice(0, 8)" :key="questionItem.id" class="question-preview-item">
              <span>{{ questionItem.contentPreview }}</span>
              <n-tag size="small" :type="questionItem.typeTag">{{ questionItem.typeText }}</n-tag>
            </div>
          </div>
        </div>

        <div v-show="createStep === 3" class="wizard-pane">
          <n-grid :cols="3" :x-gap="16" responsive="screen">
            <n-form-item-gi label="作答时长">
              <n-input-number v-model:value="createForm.duration" :min="10" :max="300" class="full-width" />
            </n-form-item-gi>
            <n-form-item-gi label="总分">
              <n-input-number v-model:value="createForm.total_score" :min="1" :max="1000" class="full-width" />
            </n-form-item-gi>
            <n-form-item-gi label="及格分">
              <n-input-number v-model:value="createForm.pass_score" :min="0" :max="1000" class="full-width" />
            </n-form-item-gi>
          </n-grid>
          <n-grid :cols="2" :x-gap="16" responsive="screen">
            <n-form-item-gi label="开始时间">
              <n-date-picker
                v-model:formatted-value="createForm.start_time"
                type="datetime"
                clearable
                value-format="yyyy-MM-dd HH:mm:ss"
                class="full-width"
              />
            </n-form-item-gi>
            <n-form-item-gi label="截止时间">
              <n-date-picker
                v-model:formatted-value="createForm.end_time"
                type="datetime"
                clearable
                value-format="yyyy-MM-dd HH:mm:ss"
                class="full-width"
              />
            </n-form-item-gi>
          </n-grid>
        </div>

        <div v-show="createStep === 4" class="wizard-pane">
          <n-grid :cols="2" :x-gap="16" responsive="screen">
            <n-form-item-gi label="关联班级">
              <n-select v-model:value="createForm.target_class" placeholder="请选择班级" :options="classSelectOptions" clearable />
            </n-form-item-gi>
            <n-form-item-gi v-if="!editingExam" label="创建后发布">
              <n-switch v-model:value="createForm.publish_after_create" />
            </n-form-item-gi>
          </n-grid>
          <div class="publish-summary">
            <div>
              <span>题目</span>
              <strong>{{ createForm.questions.length }}</strong>
            </div>
            <div>
              <span>总分</span>
              <strong>{{ createForm.total_score }}</strong>
            </div>
            <div>
              <span>时长</span>
              <strong>{{ createForm.duration }} 分钟</strong>
            </div>
            <div>
              <span>及格分</span>
              <strong>{{ createForm.pass_score }}</strong>
            </div>
          </div>
        </div>
      </n-form>

      <template #footer>
        <div class="modal-footer">
          <n-button @click="showCreateDialog = false">取消</n-button>
          <n-button :disabled="createStep === 1" @click="previousCreateStep">上一步</n-button>
          <n-button v-if="createStep < 4" type="primary" @click="nextCreateStep">下一步</n-button>
          <n-button v-else type="primary" :loading="createLoading" @click="submitExam">
            {{ editingExam ? '保存' : '创建' }}
          </n-button>
        </div>
      </template>
    </n-modal>

    <n-modal
      v-model:show="showDetailDialog"
      preset="card"
      title="作业详情"
      :style="{ width: '760px', maxWidth: 'calc(100vw - 32px)' }"
    >
      <n-spin :show="detailLoading">
        <n-descriptions :column="2" bordered>
          <n-descriptions-item label="作业名称">{{ examDetail.title }}</n-descriptions-item>
          <n-descriptions-item label="作业类型">
            <n-tag size="small">{{ examDetail.examTypeText }}</n-tag>
          </n-descriptions-item>
          <n-descriptions-item label="总分">{{ examDetail.totalScore }}</n-descriptions-item>
          <n-descriptions-item label="及格分">{{ examDetail.passScore }}</n-descriptions-item>
          <n-descriptions-item label="作答时长">{{ examDetail.durationMinutes }} 分钟</n-descriptions-item>
          <n-descriptions-item label="状态">
            <n-tag :type="examDetail.statusTagType">{{ examDetail.statusText }}</n-tag>
          </n-descriptions-item>
          <n-descriptions-item label="题目数量">{{ examDetail.questionCount }}</n-descriptions-item>
          <n-descriptions-item label="创建时间">{{ examDetail.createdAtText }}</n-descriptions-item>
        </n-descriptions>
        <div v-if="examDetail.description" class="exam-description">
          <strong>作业说明：</strong>
          <p>{{ examDetail.description }}</p>
        </div>

        <div v-if="examDetail.questions.length" class="detail-question-block">
          <h4>题目列表</h4>
          <n-data-table
            :columns="detailQuestionColumns"
            :data="examDetail.questions"
            :pagination="false"
            :row-key="detailQuestionRowKey"
            size="small"
            max-height="360"
          />
        </div>
      </n-spin>
      <template #footer>
        <div class="modal-footer">
          <n-button @click="showDetailDialog = false">关闭</n-button>
        </div>
      </template>
    </n-modal>

    <n-modal
      v-model:show="gradingDialogVisible"
      preset="card"
      :title="gradingExam ? `批改：${gradingExam.title}` : '批改工作台'"
      :style="{ width: '1120px', maxWidth: 'calc(100vw - 32px)' }"
    >
      <n-spin :show="gradingResultsLoading || gradingLoading">
        <div v-if="gradingResults.length && activeGradingQuestion" class="grading-workbench">
          <aside class="grading-students">
            <button
              v-for="(result, index) in gradingResults"
              :key="result.submissionId"
              type="button"
              :class="{ active: activeGradingResult?.submissionId === result.submissionId }"
              @click="selectGradingResult(result, index)"
            >
              <span>{{ result.studentName }}</span>
              <strong>{{ result.score }}</strong>
            </button>
          </aside>

          <section class="grading-question">
            <div class="question-rail">
              <button
                v-for="(question, index) in gradingDetail.questions"
                :key="question.questionId"
                type="button"
                :class="{ active: activeQuestionIndex === index, pending: question.needsManualReview }"
                @click="selectGradingQuestion(index)"
              >
                {{ index + 1 }}
              </button>
            </div>
            <h3>{{ activeGradingQuestion.content }}</h3>
            <div class="answer-grid">
              <div>
                <span>学生作答</span>
                <p>{{ activeGradingQuestion.studentAnswerText }}</p>
              </div>
              <div>
                <span>参考答案</span>
                <p>{{ activeGradingQuestion.correctAnswerText }}</p>
              </div>
            </div>
          </section>

          <aside class="grading-editor">
            <n-tag :type="activeGradingQuestion.needsManualReview ? 'warning' : 'success'" :bordered="false">
              {{ activeGradingQuestion.needsManualReview ? '待批改' : '已计分' }}
            </n-tag>
            <n-form label-placement="top">
              <n-form-item label="得分">
                <n-input-number
                  v-model:value="manualScoreInput"
                  :min="0"
                  :max="activeGradingQuestion.maxScore"
                  class="full-width"
                />
              </n-form-item>
              <n-form-item label="评语">
                <n-input v-model:value="manualFeedbackInput" type="textarea" placeholder="可选评语" />
              </n-form-item>
            </n-form>
            <div class="grading-actions">
              <n-button secondary @click="previousGradingItem">
                <template #icon>
                  <AppIcon name="ArrowLeft" />
                </template>
                上一题
              </n-button>
              <n-button secondary @click="nextGradingItem">下一题</n-button>
              <n-button type="primary" :loading="gradingSaving" @click="saveCurrentGrade">
                <template #icon>
                  <AppIcon name="Save" />
                </template>
                保存
              </n-button>
            </div>
          </aside>
        </div>
        <n-empty v-else description="暂无提交记录" />
      </n-spin>
    </n-modal>

    <n-modal
      v-model:show="analysisDialogVisible"
      preset="card"
      :title="analysisExam ? `成绩分析：${analysisExam.title}` : '成绩分析'"
      :style="{ width: '1040px', maxWidth: 'calc(100vw - 32px)' }"
    >
      <n-spin :show="analysisLoading">
        <div class="analysis-workbench">
          <div class="analysis-stats">
            <div v-for="stat in analysisStatCards" :key="stat.label">
              <span>{{ stat.label }}</span>
              <strong>{{ stat.value }}</strong>
            </div>
          </div>

          <section class="analysis-section">
            <h3>分数分布</h3>
            <div class="bar-list">
              <div v-for="item in scoreDistributionItems" :key="item.label" class="bar-row">
                <span>{{ item.label }}</span>
                <div class="bar-track">
                  <i :style="{ width: `${item.percent}%` }" />
                </div>
                <strong>{{ item.count }}</strong>
              </div>
            </div>
          </section>

          <section class="analysis-section">
            <h3>逐题正确率</h3>
            <div class="bar-list">
              <div v-for="item in questionAccuracyItems" :key="item.questionId" class="bar-row question-row">
                <span>{{ item.content }}</span>
                <div class="bar-track">
                  <i :style="{ width: `${item.accuracy}%` }" />
                </div>
                <strong>{{ item.accuracy }}%</strong>
              </div>
            </div>
          </section>

          <section class="analysis-section">
            <h3>低分学生</h3>
            <div class="low-score-list">
              <div v-for="student in lowScoreStudents" :key="student.studentId" class="low-score-item">
                <span>{{ student.studentName }}</span>
                <strong>{{ student.score }}</strong>
                <n-button size="small" text type="primary" @click="openStudentProfile(student.studentId)">画像</n-button>
              </div>
              <n-empty v-if="!lowScoreStudents.length" description="暂无低分学生" />
            </div>
          </section>
        </div>
      </n-spin>
    </n-modal>
  </div>
</template>

<script setup lang="ts">
/**
 * 教师端作业管理页面。
 *
 * :Project: adaptive-edu
 * :File: ExamManageView.vue
 * :Author: Qintsg
 * :Date: 2026-06-16
 */
import { computed, h } from 'vue'
import { useRouter } from 'vue-router'
import { NButton, NSpace, NTag, type DataTableColumns } from 'naive-ui'

import AppIcon from '@/components/common/AppIcon.vue'
import PageHero from '@/components/common/PageHero.vue'
import { renderIcon } from '@/theme/icons'
import CourseWorkspaceTabs from './course-detail/CourseWorkspaceTabs.vue'
import { useTeacherExamManage } from './useTeacherExamManage'
import type { EntityId, ExamSummary, QuestionSummary } from './examManageModels'

const router = useRouter()

const {
  activeGradingQuestion,
  activeGradingResult,
  activeQuestionIndex,
  activeTab,
  analysisDialogVisible,
  analysisExam,
  analysisLoading,
  analysisStatistics,
  classes,
  createForm,
  createLoading,
  createStep,
  deleteExam,
  detailLoading,
  editExam,
  editingExam,
  examDetail,
  examFormRef,
  examRules,
  examTotal,
  exams,
  filteredQuestionList,
  gradingDetail,
  gradingDialogVisible,
  gradingExam,
  gradingLoading,
  gradingResults,
  gradingResultsLoading,
  gradingSaving,
  loadExams,
  lowScoreStudents,
  loading,
  manualFeedbackInput,
  manualScoreInput,
  nextCreateStep,
  nextGradingItem,
  openAnalysisDialog,
  openCreateDialog,
  openGradingWorkbench,
  pagination,
  previousCreateStep,
  previousGradingItem,
  publishExam,
  questionAccuracyItems,
  questionSearchKeyword,
  randomPickCount,
  randomQuestionType,
  randomSelectQuestions,
  saveCurrentGrade,
  scoreDistributionItems,
  selectGradingQuestion,
  selectGradingResult,
  selectedQuestionPreview,
  showCreateDialog,
  showDetailDialog,
  submitExam,
  unpublishExam,
  viewExam
} = useTeacherExamManage()

const examTypeOptions = [
  { label: '章节测试', value: 'chapter' },
  { label: '期中作业', value: 'midterm' },
  { label: '期末作业', value: 'final' },
  { label: '随堂小测', value: 'quiz' },
  { label: '练习', value: 'practice' }
]

const questionTypeOptions = [
  { label: '单选', value: 'single_choice' },
  { label: '多选', value: 'multiple_choice' },
  { label: '判断', value: 'true_false' },
  { label: '填空', value: 'fill_blank' },
  { label: '简答', value: 'short_answer' }
]

const classSelectOptions = computed(() => classes.value.map((classItem) => ({
  label: classItem.name,
  value: classItem.id
})))

const questionSelectOptions = computed(() => filteredQuestionList.value.map((questionItem) => ({
  label: `${questionItem.typeText} · ${questionItem.contentPreview}`,
  value: questionItem.id
})))

const createDialogTitle = computed(() => editingExam.value ? '编辑作业' : '创建作业')
const gradableExams = computed(() => exams.value.filter(exam => exam.isPublished || exam.submissionCount > 0))
const analyzableExams = computed(() => exams.value.filter(exam => exam.submissionCount > 0))
const analysisStatCards = computed(() => [
  { label: '提交数', value: analysisStatistics.value.totalSubmissions },
  { label: '均分', value: analysisStatistics.value.avgScore },
  { label: '通过率', value: `${analysisStatistics.value.passRate}%` },
  { label: '最高分', value: analysisStatistics.value.maxScore },
  { label: '最低分', value: analysisStatistics.value.minScore }
])

const examColumns: DataTableColumns<ExamSummary> = [
  { title: '作业名称', key: 'title', minWidth: 190, ellipsis: { tooltip: true } },
  { title: '类型', key: 'examTypeText', width: 110 },
  { title: '总分', key: 'totalScore', width: 80 },
  { title: '提交', key: 'submissionCount', width: 80 },
  { title: '开始时间', key: 'startTimeText', width: 170 },
  { title: '截止时间', key: 'endTimeText', width: 170 },
  {
    title: '状态',
    key: 'statusText',
    width: 100,
    render(row) {
      return h(NTag, { type: row.statusTagType, bordered: false }, { default: () => row.statusText })
    }
  },
  {
    title: '操作',
    key: 'actions',
    width: 370,
    render(row) {
      return h(NSpace, { size: 6, wrap: false }, {
        default: () => [
          h(NButton, { size: 'small', text: true, type: 'primary', renderIcon: renderIcon('Eye'), onClick: () => { void viewExam(row) } }, { default: () => '查看' }),
          row.isDraft
            ? h(NButton, { size: 'small', text: true, type: 'warning', renderIcon: renderIcon('Edit'), onClick: () => editExam(row) }, { default: () => '编辑' })
            : null,
          row.isDraft
            ? h(NButton, { size: 'small', text: true, type: 'success', renderIcon: renderIcon('CheckCircle'), onClick: () => { void publishExam(row) } }, { default: () => '发布' })
            : null,
          row.isPublished
            ? h(NButton, { size: 'small', text: true, type: 'warning', onClick: () => { void unpublishExam(row) } }, { default: () => '取消发布' })
            : null,
          h(NButton, { size: 'small', text: true, type: 'primary', renderIcon: renderIcon('Save'), disabled: !row.submissionCount, onClick: () => { void openGradingWorkbench(row) } }, { default: () => '批改' }),
          h(NButton, { size: 'small', text: true, type: 'primary', renderIcon: renderIcon('DataAnalysis'), disabled: !row.submissionCount, onClick: () => { void openAnalysisDialog(row) } }, { default: () => '分析' }),
          h(NButton, { size: 'small', text: true, type: 'error', renderIcon: renderIcon('Delete'), onClick: () => { void deleteExam(row) } }, { default: () => '删除' })
        ].filter(Boolean)
      })
    }
  }
]

const detailQuestionColumns: DataTableColumns<QuestionSummary> = [
  { title: '#', key: 'index', width: 56, render: (_row, index) => index + 1 },
  { title: '题目内容', key: 'contentPreview', minWidth: 260, ellipsis: { tooltip: true } },
  {
    title: '题型',
    key: 'typeText',
    width: 90,
    align: 'center',
    render(row) {
      return h(NTag, { size: 'small', type: row.typeTag, bordered: false }, { default: () => row.typeText })
    }
  },
  { title: '分值', key: 'score', width: 80, align: 'center' }
]

function examRowKey(row: ExamSummary): EntityId {
  return row.id
}

function detailQuestionRowKey(row: QuestionSummary): EntityId {
  return row.id
}

function openStudentProfile(studentId: EntityId): void {
  void router.push({ name: 'TeacherStudentProfile', params: { studentId } })
}
</script>

<style scoped src="./ExamManageView.css"></style>
