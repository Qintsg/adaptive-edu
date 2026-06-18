<template>
  <div class="feedback-report-view">
    <!-- Page-level navigation keeps the report in the homework flow. -->
    <n-page-header @back="goBack" class="page-header">
      <template #content>
        <span>作业反馈报告</span>
      </template>
      <template #extra>
        <n-button secondary @click="printReport">
          <template #icon>
            <n-icon><Document /></n-icon>
          </template>
          打印
        </n-button>
      </template>
    </n-page-header>

    <div v-if="loading" class="loading-container">
      <n-skeleton :rows="15" animated />
    </div>

    <template v-else>
      <div class="report-layout">
        <aside class="report-history-panel">
          <div class="history-head">
            <div>
              <span>已完成报告</span>
              <strong>反馈历史</strong>
            </div>
            <n-spin v-if="historyLoading" size="small" />
          </div>

          <div v-if="feedbackHistory.length" class="history-list">
            <button
              v-for="item in feedbackHistory"
              :key="item.reportId"
              type="button"
              class="history-item"
              :class="{ active: item.examId === examResult.reportId }"
              @click="openHistoryReport(item)"
            >
              <span>{{ item.examTitle }}</span>
              <strong>{{ item.score }} / {{ item.totalScore }}</strong>
              <em>{{ item.generatedAt || '已生成' }}</em>
              <n-tag size="small" :bordered="false" type="success">已完成</n-tag>
            </button>
          </div>
          <n-empty v-else description="暂无历史反馈" size="small" />
        </aside>

        <main class="report-main">
          <!-- Score overview stays visible even while the AI report is still polling. -->
          <n-card class="score-card" shadow="hover">
            <div class="score-content">
              <div class="score-circle">
                <n-progress type="circle" :percentage="scorePercent" :width="152" :stroke-width="12" :color="scoreColor">
                  <template #default>
                    <div class="score-text">
                      <span class="score-value">{{ examResult.score }}</span>
                      <span class="score-unit">/ {{ examResult.totalScore }}</span>
                    </div>
                  </template>
                </n-progress>
              </div>
              <div class="score-info">
                <h2>{{ examResult.titleText }}</h2>
                <div class="score-stats">
                  <div class="stat-item">
                    <span class="stat-label">答对题数</span>
                    <span class="stat-value correct">{{ examResult.correctCount }}</span>
                  </div>
                  <div class="stat-item">
                    <span class="stat-label">错误题数</span>
                    <span class="stat-value wrong">{{ examResult.wrongCount }}</span>
                  </div>
                  <div class="stat-item">
                    <span class="stat-label">正确率</span>
                    <span class="stat-value">{{ examResult.accuracy }}%</span>
                  </div>
                  <div class="stat-item">
                    <span class="stat-label">结果</span>
                    <span class="stat-value" :class="examResult.passed ? 'correct' : 'wrong'">
                      {{ examResult.passed ? '通过' : '未通过' }}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </n-card>

          <n-card class="analysis-card" shadow="hover">
            <template #header>
              <div class="card-header">
                <span><n-icon>
                    <MagicStick />
                  </n-icon> AI 智能分析</span>
                <div class="report-meta">
                  <span>{{ reportEvidenceLabel }}</span>
                  <span>{{ generatedAtLabel }}</span>
                  <n-tag :type="statusTagType" :bordered="false">{{ statusLabel }}</n-tag>
                </div>
              </div>
            </template>

            <div class="analysis-content">
          <!-- Status alert changes first so the student immediately knows whether to wait or retry. -->
          <n-alert v-if="feedbackStatus === 'pending'" :title="aiAnalysis.summary || '成绩已生成，AI 报告正在生成中...'" type="info"
            :closable="false" show-icon />
          <n-alert v-else-if="feedbackStatus === 'failed'" title="AI 报告生成失败，可以重新获取" type="warning" :closable="false"
            show-icon />
          <n-alert v-else :title="aiAnalysis.summary || '暂无分析摘要'" type="info" :closable="false" show-icon />

          <!-- Pending state keeps the page useful while background generation finishes. -->
          <div v-if="feedbackStatus === 'pending'" class="ai-pending">
            <n-progress :percentage="aiProgressPercent" :stroke-width="10" :show-text="true" status="" />
            <p class="ai-progress-stage">{{ aiProgressStageText }}</p>
          </div>

          <!-- Failed state exposes a single retry action instead of stale partial content. -->
          <div v-else-if="feedbackStatus === 'failed'" class="ai-retry">
            <n-button type="primary" size="small" :loading="aiRetrying" @click="retryAIFeedback">
              重新获取 AI 分析
            </n-button>
          </div>

          <template v-else>
            <!-- Each section is rendered independently because the backend may omit some fields. -->
            <div v-if="aiAnalysis.analysis" class="feedback-section">
              <h4>综合分析</h4>
              <div class="markdown-body" v-html="renderMarkdown(aiAnalysis.analysis)" />
            </div>

            <div v-if="aiAnalysis.knowledgeGaps.length" class="feedback-section">
              <h4>薄弱知识点</h4>
              <div class="tag-group">
                <n-tag v-for="(gap, index) in aiAnalysis.knowledgeGaps" :key="`gap-${index}`" type="warning"
                  :bordered="false">
                  {{ gap }}
                </n-tag>
              </div>
              <n-button size="small" secondary @click="applySuggestion()">
                <template #icon>
                  <n-icon><ArrowRight /></n-icon>
                </template>
                带着薄弱点继续学习
              </n-button>
            </div>

            <div v-if="aiAnalysis.suggestions.length" class="feedback-section">
              <h4>改进建议</h4>
              <ul class="action-list">
                <li v-for="(suggestion, index) in aiAnalysis.suggestions" :key="`suggestion-${index}`">
                  <span>{{ suggestion }}</span>
                  <n-button size="tiny" secondary @click="applySuggestion()">
                    <template #icon>
                      <n-icon><ArrowRight /></n-icon>
                    </template>
                    应用建议
                  </n-button>
                </li>
              </ul>
            </div>

            <!-- Task items may arrive as plain strings or richer objects, so the template normalizes both. -->
            <div v-if="aiAnalysis.nextTasks.length" class="feedback-section">
              <h4>下一步学习任务</h4>
              <ul class="action-list">
                <li v-for="(task, index) in aiAnalysis.nextTasks" :key="`task-${index}`">
                  <span>{{ task }}</span>
                  <n-button size="tiny" secondary @click="applySuggestion()">
                    <template #icon>
                      <n-icon><ArrowRight /></n-icon>
                    </template>
                    去执行
                  </n-button>
                </li>
              </ul>
            </div>

            <!-- Mastery change cards expose before/after percentages without forcing chart reading. -->
            <div v-if="masteryChanges.length" class="feedback-section">
              <h4>知识掌握度变化</h4>
              <div class="mastery-change-list">
                <div v-for="item in masteryChanges" :key="item.knowledgePointId" class="mastery-change-item">
                  <div>
                    <span>{{ item.knowledgePointName }}</span>
                    <strong>{{ Math.round((item.masteryBefore || 0) * 100) }}% -> {{ Math.round((item.masteryAfter || 0) *
                      100) }}%</strong>
                  </div>
                  <n-button size="tiny" secondary @click="applySuggestion(item.knowledgePointId)">
                    定位知识点
                  </n-button>
                </div>
              </div>
            </div>

            <!-- Duplicate conclusion text is hidden in script to avoid repeating the same sentence. -->
            <div v-if="displayConclusion" class="conclusion-section">
              <div class="markdown-body" v-html="renderMarkdown(displayConclusion)" />
            </div>
          </template>
            </div>
          </n-card>

          <n-card class="detail-card" shadow="hover">
        <template #header>
          <span>答题详情</span>
        </template>

        <n-collapse>
          <!-- Question review stays expanded per item so the student can inspect mistakes selectively. -->
          <n-collapse-item v-for="(question, index) in questionDetails" :key="question.questionId" :name="index">
            <template #title>
              <span>第 {{ index + 1 }} 题</span>
              <n-tag :type="question.isCorrect ? 'success' : 'error'" size="small" class="title-tag">
                {{ question.isCorrect ? '正确' : '错误' }}
              </n-tag>
            </template>

            <p class="question-content">{{ question.contentText }}</p>

            <!-- Option styling highlights both correctness and the student's own selection path. -->
            <div v-if="question.optionList.length" class="option-review">
              <div v-for="option in question.optionList" :key="`${question.questionId}-${option.optionKey}`"
                class="option-row" :class="{ correct: option.isCorrectOption, selected: option.isStudentSelected }">
                <span class="option-prefix">{{ option.optionPrefix }}</span>
                <span class="option-text">{{ option.optionText }}</span>
                <n-tag v-if="option.isCorrectOption" size="small" type="success" :bordered="false">正确选项</n-tag>
                <n-tag v-if="option.isStudentSelected" size="small" :type="question.isCorrect ? 'success' : 'warning'"
                  :bordered="false">
                  你的选择
                </n-tag>
              </div>
            </div>

            <p>
              <span class="label">你的答案：</span>
              <span :class="question.isCorrect ? 'correct-answer' : 'wrong-answer'">
                {{ question.studentAnswerText || formatAnswer(question.studentAnswer) }}
              </span>
            </p>
            <p>
              <span class="label">正确答案：</span>
              <span class="correct-answer">
                {{ question.correctAnswerText || formatAnswer(question.correctAnswer) }}
              </span>
            </p>
            <p v-if="question.analysisText" class="analysis-note">
              <span class="label">解析：</span>{{ question.analysisText }}
            </p>
          </n-collapse-item>
        </n-collapse>

        <n-empty v-if="!questionDetails.length" description="暂无答题详情" />
          </n-card>

          <!-- Action bar keeps the likely next decisions grouped at the bottom of the report. -->
          <div class="action-bar">
            <n-button @click="goBack" size="large">返回作业列表</n-button>
            <n-button v-if="!examResult.passed" type="warning" size="large" @click="retryExam">
              再做一次
            </n-button>
            <n-button type="primary" size="large" @click="goToLearningPath">
              继续学习
            </n-button>
          </div>
        </main>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
/**
 * 作业反馈报告视图。
 *
 * :Project: adaptive-edu
 * :File: FeedbackReportView.vue
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import {
  ArrowRight24Regular as ArrowRight,
  Document24Regular as Document,
  Wand24Regular as MagicStick
} from '@vicons/fluent'

import { renderMarkdown } from '@/utils/markdown'
import { useFeedbackReport } from './useFeedbackReport'

const {
  applySuggestion,
  aiAnalysis,
  aiProgressPercent,
  aiProgressStageText,
  aiRetrying,
  displayConclusion,
  examResult,
  feedbackHistory,
  feedbackStatus,
  formatAnswer,
  generatedAtLabel,
  goBack,
  goToLearningPath,
  historyLoading,
  loading,
  masteryChanges,
  openHistoryReport,
  printReport,
  questionDetails,
  reportEvidenceLabel,
  retryAIFeedback,
  retryExam,
  scoreColor,
  scorePercent,
  statusLabel,
  statusTagType
} = useFeedbackReport()
</script>

<style scoped src="./FeedbackReportView.css"></style>
