<template>
  <n-card class="stage-test-card" shadow="hover">
    <template #header>
      <div class="card-header">
        <span>{{ stageTestTitle }}</span>
        <n-tag v-if="hasStageTestResult" :type="stageTestResult.isPassed ? 'success' : 'error'" size="small">
          {{ stageTestResult.isPassed ? '已通过' : '未通过' }}
        </n-tag>
        <n-tag v-else type="warning" size="small">{{ stageTestQuestions.length }} 题</n-tag>
      </div>
    </template>

    <div v-if="stageTestLoading" style="padding: 20px; text-align: center;">
      <n-skeleton :rows="5" animated />
    </div>

    <div v-else-if="hasStageTestResult" class="stage-test-result">
      <div class="stage-result-summary">
        <div class="result-score" :style="{ color: stageTestResult.isPassed ? '#22a06b' : '#d45050' }">
          {{ stageTestResult.scoreValue }} <span class="result-score-unit">/ {{ stageTestResult.totalScoreValue || 100 }}</span>
        </div>
        <div class="stage-result-metrics">
          <div class="metric-card">
            <span class="metric-label">答对题数</span>
            <strong>{{ stageTestResult.correctCount }} / {{ stageTestResult.totalCount }}</strong>
          </div>
          <div class="metric-card">
            <span class="metric-label">通过线</span>
            <strong>{{ stageTestPassScore }} 分</strong>
          </div>
        </div>
      </div>

      <p v-if="!stageTestResult.isPassed" style="color: #909399; font-size: 13px;">
        未达到及格线 {{ stageTestPassScore }} 分，建议复习后重试
      </p>

      <div v-if="hasStageFeedbackReport" class="stage-report-card">
        <h4>AI 分析报告</h4>
        <p v-if="stageTestResult.feedbackReport.summaryText" class="stage-report-summary">
          {{ stageTestResult.feedbackReport.summaryText }}
        </p>
        <p v-if="stageTestResult.feedbackReport.analysisText" class="stage-report-analysis">
          {{ stageTestResult.feedbackReport.analysisText }}
        </p>
        <div v-if="stageTestResult.feedbackReport.knowledgeGapList.length" class="stage-report-section">
          <h5>薄弱知识点</h5>
          <div class="stage-gap-tags">
            <n-tag
              v-for="(item, idx) in stageTestResult.feedbackReport.knowledgeGapList"
              :key="`gap-${idx}`"
              type="warning"
              :bordered="false"
            >
              {{ item }}
            </n-tag>
          </div>
        </div>
        <div v-if="stageTestResult.feedbackReport.recommendationList.length" class="stage-report-section">
          <h5>改进建议</h5>
          <ul>
            <li v-for="(item, idx) in stageTestResult.feedbackReport.recommendationList" :key="`rec-${idx}`">
              {{ item }}
            </li>
          </ul>
        </div>
        <div v-if="stageTestResult.feedbackReport.nextTaskList.length" class="stage-report-section">
          <h5>下一步任务</h5>
          <ul>
            <li v-for="(item, idx) in stageTestResult.feedbackReport.nextTaskList" :key="`task-${idx}`">
              {{ item }}
            </li>
          </ul>
        </div>
        <div v-if="stageTestResult.masteryChangeList.length" class="stage-report-section">
          <h5>知识掌握度变化</h5>
          <div class="stage-mastery-list">
            <div
              v-for="item in stageTestResult.masteryChangeList"
              :key="item.pointId || item.pointName"
              class="stage-mastery-item"
            >
              <span>{{ item.pointName }}</span>
              <strong>{{ item.masteryBeforePercent }}% -> {{ item.masteryAfterPercent }}%</strong>
            </div>
          </div>
        </div>
        <p v-if="displayStageConclusion" class="stage-report-encouragement">
          {{ displayStageConclusion }}
        </p>
      </div>

      <div v-if="stageTestResult.mistakeList.length" class="stage-mistake-list">
        <h4>错题回顾</h4>
        <div v-for="mistake in stageTestResult.mistakeList" :key="mistake.questionId" class="stage-mistake-item">
          <p class="stage-mistake-title">{{ mistake.questionText || `题目 ${mistake.questionId}` }}</p>
          <p><span class="mistake-label">你的答案：</span>{{ mistake.studentAnswerDisplayText || formatStageAnswer(mistake.studentAnswer) }}</p>
          <p><span class="mistake-label">正确答案：</span>{{ mistake.correctAnswerDisplayText || formatStageAnswer(mistake.correctAnswer) }}</p>
          <p v-if="mistake.analysisText"><span class="mistake-label">解析：</span>{{ mistake.analysisText }}</p>
        </div>
      </div>

      <n-button v-if="!stageTestResult.isPassed" type="warning" @click="retryStageTest" style="margin-top: 12px;">
        重新作答
      </n-button>
      <n-button v-else type="success" @click="goBack" style="margin-top: 12px;">
        返回学习路径
      </n-button>
    </div>

    <div v-else-if="stageTestQuestions.length" class="stage-test-questions">
      <div class="stage-test-intro">
        <div class="stage-test-intro-text">
          <h4>{{ stageTestTitle }}</h4>
          <p>按作业方式完成本轮诊断，题目统一计分，提交后将生成 AI 分析报告。</p>
        </div>
        <div class="stage-test-intro-meta">
          <n-tag type="warning" :bordered="false">共 {{ stageTestQuestions.length }} 题</n-tag>
          <n-tag type="success" :bordered="false">总分 100</n-tag>
        </div>
      </div>

      <div v-for="(question, idx) in stageTestQuestions" :key="question.questionId" class="question-item">
        <div class="question-head">
          <span class="question-order">第 {{ idx + 1 }} 题</span>
          <span class="question-score">{{ question.scoreValue }} 分</span>
        </div>
        <p class="question-title">{{ question.contentText }}</p>
        <n-checkbox-group
          v-if="question.questionType === 'multiple_choice'"
          :value="resolveStageAnswer(question.questionId)"
          class="question-options"
          @update:value="updateStageAnswer(question.questionId, $event)"
        >
          <n-checkbox
            v-for="option in question.optionList"
            :key="option.optionKey"
            :value="option.answerValue"
            class="question-option"
          >
            {{ option.optionKey }}. {{ option.optionLabel }}
          </n-checkbox>
        </n-checkbox-group>
        <n-radio-group
          v-else
          :value="resolveStageAnswer(question.questionId)"
          class="question-options"
          @update:value="updateStageAnswer(question.questionId, $event)"
        >
          <n-radio
            v-for="option in question.optionList"
            :key="option.optionKey"
            :value="option.answerValue"
            class="question-option"
          >
            {{ option.optionKey }}. {{ option.optionLabel }}
          </n-radio>
        </n-radio-group>
      </div>

      <n-button type="primary" @click="submitStageTestAnswers" :loading="stageTestLoading" style="width: 100%; margin-top: 16px;">
        提交答案
      </n-button>
    </div>

    <n-empty v-else description="暂无测试题目">
      <template #description>
        <p>当前暂无匹配的测试题目</p>
        <p style="font-size: 12px; color: #909399;">请联系教师补充题库或稍后重试</p>
      </template>
      <n-button type="primary" size="small" @click="loadStageTest">重新加载</n-button>
    </n-empty>
  </n-card>
</template>

<script setup lang="ts">
/**
 * 学生任务学习页的阶段测试卡。
 *
 * :Project: adaptive-edu
 * :File: TaskLearningStageTestCard.vue
 * :Author: Qintsg
 * :Date: 2026-06-14
 */
import type {
  StageAnswerMap,
  StageQuestionModel,
  StageTestResultModel
} from '../taskLearningModels'

const props = withDefaults(defineProps<{
  stageTestLoading: boolean
  stageTestTitle: string
  hasStageTestResult: boolean
  stageTestResult: StageTestResultModel
  stageTestQuestions: StageQuestionModel[]
  stageTestAnswers: StageAnswerMap
  stageTestPassScore: number
  displayStageConclusion: string
  hasStageFeedbackReport: boolean
  formatStageAnswer: (answerValue: unknown) => string
  loadStageTest: () => Promise<void>
  retryStageTest: () => void
  submitStageTestAnswers: () => Promise<void>
  goBack: () => void
}>(), {
  stageTestLoading: false,
  stageTestTitle: '',
  hasStageTestResult: false,
  stageTestQuestions: () => [],
  stageTestAnswers: () => ({}),
  stageTestPassScore: 60,
  displayStageConclusion: '',
  hasStageFeedbackReport: false
})

const emit = defineEmits<{
  'update:stageTestAnswers': [value: StageAnswerMap]
}>()

/**
 * 读取指定题目的当前答案。
 *
 * :param questionId: 题目 ID。
 * :returns: 当前答案。
 */
function resolveStageAnswer(questionId: number | string): StageAnswerMap[string] {
  return props.stageTestAnswers[questionId]
}

/**
 * 向父组件同步阶段测试答案。
 *
 * :param questionId: 题目 ID。
 * :param value: Naive UI 输入值。
 * :returns: 无返回值。
 */
function updateStageAnswer(questionId: number | string, value: StageAnswerMap[string]): void {
  emit('update:stageTestAnswers', {
    ...props.stageTestAnswers,
    [questionId]: value
  })
}
</script>

<style scoped src="../TaskLearningStageTest.css"></style>
