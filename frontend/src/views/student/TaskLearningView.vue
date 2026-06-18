<template>
  <n-spin :show="loading">
  <div class="task-learning-view fade-in-up">
    <n-page-header @back="goBack" class="page-header">
      <template #content>
        <span>{{ currentTask.titleText || '任务学习' }}</span>
      </template>
      <template #extra>
        <n-button type="primary" secondary @click="chatDrawerVisible = true">
          <template #icon>
            <n-icon><ChatDotRound /></n-icon>
          </template>
          AI助手
        </n-button>
      </template>
    </n-page-header>

    <div class="content-row" :class="{ 'test-layout': isTestNode }">
      <!-- 学习资源列表 -->
      <div v-if="!isTestNode" class="main-col">
        <n-card class="resources-card" shadow="hover">
          <template #header>
            <div class="card-header">
              <span>学习资源</span>
              <span v-if="resourceRecords.length" class="resource-count">{{ completedResourceCount }} / {{
                resourceRecords.length }}
                已完成</span>
            </div>
          </template>

          <div v-if="loading" class="loading-container">
            <n-skeleton :rows="5" animated />
          </div>
          <n-empty v-else-if="!resourceRecords.length" description="暂无学习资源">
            <template #description>
              <div class="empty-ai-searching">
                <n-icon :class="{ 'is-loading': aiResourcesLoading }">
                  <MagicStick />
                </n-icon>
                <span>{{ aiResourcesLoading ? 'AI 正在联网查找适合你的学习资源，请稍候…' : 'AI 暂未找到合适资源，稍后会继续补充推荐。' }}</span>
              </div>
            </template>
          </n-empty>

          <div v-else class="resources-list">
            <div v-for="resourceRecord in resourceRecords" :key="resourceRecord.resourceId" class="resource-item"
              :class="{ completed: resourceRecord.isCompleted, active: currentResourceRecord.resourceId === resourceRecord.resourceId }"
              @click="selectResource(resourceRecord)">
              <div class="resource-icon">
                <n-icon v-if="resourceRecord.isCompleted">
                  <CircleCheck />
                </n-icon>
                <n-icon v-else-if="resourceRecord.resourceType === 'video'">
                  <VideoPlay />
                </n-icon>
                <n-icon v-else-if="resourceRecord.resourceType === 'document'">
                  <Document />
                </n-icon>
                <n-icon v-else>
                  <Reading />
                </n-icon>
              </div>
              <div class="resource-info">
                <h4>{{ resourceRecord.titleText }}</h4>
              </div>
              <n-tag v-if="!resourceRecord.isRequired" size="small" type="warning" :bordered="false">选修</n-tag>
              <n-tag v-if="resourceRecord.isServerHosted" size="small" type="success" :bordered="false">本地</n-tag>
              <n-tag v-else size="small" type="info" :bordered="false">外部</n-tag>
              <n-tag v-if="resourceRecord.sourceText" size="small" type="info" :bordered="false">
                {{ resourceRecord.sourceText }}
              </n-tag>
              <n-icon class="resource-arrow">
                <ArrowRight />
              </n-icon>
            </div>
            <!-- AI资源加载中提示 -->
            <div v-if="aiResourcesLoading" class="ai-loading-hint">
              <n-icon class="is-loading">
                <MagicStick />
              </n-icon>
              <span>AI 正在联网查找并筛选适合你的学习资源...</span>
            </div>
          </div>
        </n-card>

        <!-- 节点目标 -->
        <n-card v-if="currentTask.descriptionText && !isTestNode" class="goal-card" shadow="hover"
          style="margin-top: 20px;">
          <template #header><span>学习目标</span></template>
          <div class="goal-content">
            <p style="margin: 0; color: #606266; line-height: 1.8;">{{ currentTask.descriptionText }}</p>
            <div v-if="masteryBeforeRate !== null || masteryAfterRate !== null" class="goal-mastery-card">
              <div class="goal-mastery-title">知识掌握度</div>
              <div class="goal-mastery-grid">
                <div class="goal-mastery-item">
                  <span>学习前</span>
                  <strong>{{ Math.round((masteryBeforeRate || 0) * 100) }}%</strong>
                </div>
                <div v-if="masteryAfterRate !== null" class="goal-mastery-item success">
                  <span>学习后</span>
                  <strong>{{ Math.round((masteryAfterRate || 0) * 100) }}%</strong>
                </div>
              </div>
            </div>
          </div>
        </n-card>
      </div>

      <!-- 右侧面板 / 测试节点全宽面板 -->
      <div class="side-col">
        <!-- 学习进度 -->
        <n-card v-if="!isTestNode" class="progress-card" shadow="hover">
          <template #header><span>学习进度</span></template>
          <div class="progress-content">
            <n-progress type="circle" :percentage="progressPercent" :width="150" :stroke-width="12" />
            <div class="progress-stats">
              <p>已完成 <strong>{{ completedResourceCount }}</strong> / {{ resourceRecords.length }} 个资源</p>
            </div>
          </div>
          <n-divider />
          <div class="action-buttons">
            <n-button type="success" size="large" :disabled="!allCompleted" @click="completeTask">
              完成学习
            </n-button>
          </div>
        </n-card>

        <!-- 节点练习测验 -->
        <n-card v-if="hasNodeExam && !isTestNode" class="quiz-card" shadow="hover" style="margin-top: 20px;">
          <template #header>
            <div class="card-header">
              <span>节点作业</span>
              <n-tag v-if="hasNodeQuizResult" :type="nodeQuizResult.isPassed ? 'success' : 'error'" size="small">
                {{ nodeQuizResult.isPassed ? '已通过' : '未通过' }}
              </n-tag>
            </div>
          </template>
          <div v-if="hasNodeQuizResult" class="quiz-result">
            <p>得分：<strong :style="{ color: nodeQuizResult.isPassed ? '#67c23a' : '#f56c6c' }">{{
              nodeQuizResult.scoreValue
            }}分</strong>
            </p>
            <p v-if="!nodeQuizResult.isPassed" style="color: #909399; font-size: 13px;">未达到及格线，建议复习后重新作答</p>
            <n-button v-if="!nodeQuizResult.isPassed" type="warning" size="small"
              @click="resetNodeQuizResult">重新作答</n-button>
          </div>
          <div v-else>
            <p style="color: #606266; margin: 0 0 12px;">{{ currentNodeExam.titleText }} · 及格线 {{
              currentNodeExam.passScore
            }}分</p>
            <n-button type="primary" size="small" @click="startQuiz" :disabled="!allCompleted">
              {{ allCompleted ? '开始作业' : '完成所有资源后可作答' }}
            </n-button>
          </div>
        </n-card>

        <!-- 嵌入式阶段测试 -->
        <div v-if="isTestNode" ref="stageTestCardRef" class="stage-test-anchor">
          <TaskLearningStageTestCard
            :stage-test-loading="stageTestLoading"
            :stage-test-title="stageTestTitle"
            :has-stage-test-result="hasStageTestResult"
            :stage-test-result="stageTestResult"
            :stage-test-questions="stageTestQuestions"
            v-model:stage-test-answers="stageTestAnswers"
            :stage-test-pass-score="stageTestPassScore"
            :display-stage-conclusion="displayStageConclusion"
            :has-stage-feedback-report="hasStageFeedbackReport"
            :format-stage-answer="formatStageAnswer"
            :load-stage-test="loadStageTest"
            :retry-stage-test="retryStageTest"
            :submit-stage-test-answers="submitStageTestAnswers"
            :go-back="goBack"
          />
        </div>
      </div>
    </div>

    <div class="intro-section">
      <TaskLearningIntroCard
        :has-node-intro="hasNodeIntro"
        :is-test-node="isTestNode"
        :intro-loading="introLoading"
        :node-intro="nodeIntro"
        :difficulty-tag-type="difficultyTagType"
        :difficulty-label="difficultyLabel"
        :render-markdown="renderMarkdown"
      />
    </div>

    <!-- AI 聊天抽屉 -->
    <n-drawer
      v-model:show="chatDrawerVisible"
      :width="400"
      placement="right"
      display-directive="if"
      @after-leave="handleChatDrawerClose"
    >
      <n-drawer-content title="AI 学习助手" closable>
      <template #header>
        <div class="assistant-drawer-header">
          <span>AI 学习助手</span>
          <n-button text type="primary" @click="openFullAssistant">打开完整 AI助手</n-button>
        </div>
      </template>
      <div class="chat-container">
        <div ref="chatMessagesRef" class="chat-messages">
          <div class="chat-welcome">
            <n-icon>
              <MagicStick />
            </n-icon>
            <p>我是你的AI学习助手，有关于 <strong>{{ currentTask.titleText || '本节' }}</strong> 的问题都可以问我。</p>
          </div>
          <div v-for="(msg, idx) in chatMessages" :key="idx" :class="['chat-msg', msg.role]">
            <div class="msg-bubble" v-html="formatMessage(msg.content)"></div>
            <div v-if="msg.sources?.length || msg.matchedPoint || msg.aiMeta" class="msg-meta">
              <n-tag v-if="msg.matchedPoint" size="small" type="success" :bordered="false">
                {{ msg.matchedPoint.point_name }}
              </n-tag>
              <n-tag v-for="sourceItem in msg.sources" :key="sourceItem.title || sourceItem.kind" size="small" type="info" :bordered="false">
                {{ sourceItem.title || sourceItem.kind || '来源' }}
              </n-tag>
              <AIMetaBadge v-if="msg.role === 'assistant'" :meta="msg.aiMeta" compact />
            </div>
          </div>
          <div v-if="chatLoading" class="chat-msg assistant">
            <div class="msg-bubble typing">
              <span class="typing-text">{{ chatStageText }}</span>
              <span class="typing-dots"><span></span><span></span><span></span></span>
            </div>
          </div>
        </div>
        <div class="chat-input">
          <n-input v-model:value="chatInput" placeholder="输入你的问题..." @keyup.enter="sendChat" :disabled="chatLoading">
            <template #append>
              <n-button aria-label="发送问题" title="发送问题" @click="sendChat" :loading="chatLoading">
                <template #icon>
                  <n-icon><Promotion /></n-icon>
                </template>
              </n-button>
            </template>
          </n-input>
        </div>
      </div>
      </n-drawer-content>
    </n-drawer>
  </div>
  </n-spin>
</template>

<script setup>
import {
  ArrowRight24Regular as ArrowRight,
  BookOpen24Regular as Reading,
  Chat24Regular as ChatDotRound,
  CheckmarkCircle24Regular as CircleCheck,
  Document24Regular as Document,
  PlayCircle24Regular as VideoPlay,
  Send24Regular as Promotion,
  Wand24Regular as MagicStick
} from '@vicons/fluent'
import AIMetaBadge from '@/components/common/AIMetaBadge.vue'
import { useTaskLearning } from './useTaskLearning'
import TaskLearningIntroCard from './task-learning/TaskLearningIntroCard.vue'
import TaskLearningStageTestCard from './task-learning/TaskLearningStageTestCard.vue'

const {
  allCompleted,
  aiResourcesLoading,
  chatDrawerVisible,
  chatInput,
  chatStageText,
  chatLoading,
  chatMessages,
  chatMessagesRef,
  completeTask,
  completedResourceCount,
  currentNodeExam,
  currentResourceRecord,
  currentTask,
  difficultyLabel,
  difficultyTagType,
  displayStageConclusion,
  formatMessage,
  formatStageAnswer,
  goBack,
  hasNodeExam,
  hasNodeIntro,
  hasNodeQuizResult,
  hasStageFeedbackReport,
  hasStageTestResult,
  handleChatDrawerClose,
  introLoading,
  isTestNode,
  loadStageTest,
  loading,
  masteryAfterRate,
  masteryBeforeRate,
  nodeIntro,
  nodeQuizResult,
  openFullAssistant,
  progressPercent,
  renderMarkdown,
  resetNodeQuizResult,
  resourceRecords,
  retryStageTest,
  selectResource,
  sendChat,
  stageTestAnswers,
  stageTestCardRef,
  stageTestLoading,
  stageTestPassScore,
  stageTestQuestions,
  stageTestResult,
  stageTestTitle,
  startQuiz,
  submitStageTestAnswers
} = useTaskLearning()
</script>

<style scoped src="./TaskLearningView.css"></style>
