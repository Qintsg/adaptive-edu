<script setup lang="ts">
/**
 * 学生端 A3 个性化智能体学习页。
 *
 * :Project: adaptive-edu
 * :File: AgentLearningView.vue
 * :Author: Qintsg
 * :Date: 2026-06-14
 */
import EvidenceDrawer from '@/components/agent/EvidenceDrawer.vue'
import ResourceFeedbackPanel from '@/components/agent/ResourceFeedbackPanel.vue'
import AppIcon from '@/components/common/AppIcon.vue'
import PageHero from '@/components/common/PageHero.vue'

import AgentLearningInsightSection from './agent-learning/AgentLearningInsightSection.vue'
import AgentLearningProfileSection from './agent-learning/AgentLearningProfileSection.vue'
import AgentLearningResourceSection from './agent-learning/AgentLearningResourceSection.vue'
import { useAgentLearningView } from './agent-learning/useAgentLearningView'
import {
  NButton,
  NTag
} from 'naive-ui'

const {
  applyingPath,
  canGenerate,
  currentCourseId,
  currentCourseName,
  effectSummary,
  evidenceVisible,
  existingLoading,
  extractProfile,
  feedbackLoading,
  feedbackVisible,
  form,
  generatePackage,
  jumpToKnowledgePoint,
  jumpToResourceList,
  loadExistingResources,
  loadingPackage,
  markRunComplete,
  missingSlots,
  nextProfileQuestion,
  packageResult,
  packageTaskEvents,
  packageTaskMode,
  restoredTask,
  pathBindings,
  profileFields,
  qualityReport,
  qualityResourceReports,
  qualityScoreText,
  qualityStatusText,
  qualityStatusType,
  recentFeedback,
  resources,
  selectedEvidenceResource,
  selectedFeedbackResource,
  showEvidence,
  showFeedback,
  submitFeedback,
  updateSummary,
  warnings,
  applyToPath
} = useAgentLearningView()

/**
 * 把画像缺失项追问填回输入框。
 *
 * :param prompt: 追问提示。
 * :returns: 无返回值。
 */
function fillProfilePrompt(prompt: string): void {
  const normalizedPrompt = prompt.trim()
  if (!normalizedPrompt) return
  form.profileMessage = form.profileMessage.trim()
    ? `${form.profileMessage.trim()}\n${normalizedPrompt}`
    : normalizedPrompt
}
</script>

<template>
  <div class="agent-learning-view">
    <PageHero
      eyebrow="A3 Agent"
      title="个性化智能体"
      description="把学习画像、课程证据、资源生成、路径绑定和反馈闭环放在同一张工作台里。"
    >
      <template #actions>
        <n-button type="primary" :loading="loadingPackage" :disabled="!canGenerate" @click="generatePackage">
          <template #icon><AppIcon name="Sparkle" /></template>
          生成资源包
        </n-button>
        <n-button :loading="existingLoading" @click="loadExistingResources">
          <template #icon><AppIcon name="ArrowSync" /></template>
          刷新资源
        </n-button>
      </template>
      <template #meta>
        <div class="hero-meta">
          <n-tag :bordered="false">课程：{{ currentCourseName }}</n-tag>
          <n-tag v-if="qualityReport" :type="qualityStatusType" :bordered="false">
            质量分 {{ qualityScoreText }}
          </n-tag>
        </div>
      </template>
    </PageHero>

    <div class="agent-grid">
      <div class="main-column">
        <AgentLearningProfileSection
          v-model:profile-message="form.profileMessage"
          v-model:target="form.target"
          v-model:resource-types="form.resourceTypes"
          :can-generate="canGenerate"
          :loading="loadingPackage"
          :missing-slots="missingSlots"
          :next-question="nextProfileQuestion"
          :profile-fields="profileFields"
          @extract="extractProfile"
          @fill-prompt="fillProfilePrompt"
          @generate="generatePackage"
        />

        <AgentLearningResourceSection
          :loading="loadingPackage"
          :resources="resources"
          @evidence="showEvidence"
          @feedback="showFeedback"
        />
      </div>

      <aside class="side-column">
        <AgentLearningInsightSection
          :applying-path="applyingPath"
          :effect-summary="effectSummary"
          :package-result="packageResult"
          :package-task-events="packageTaskEvents"
          :package-task-mode="packageTaskMode"
          :restored-task="restoredTask"
          :path-bindings="pathBindings"
          :quality-report="qualityReport"
          :quality-resource-reports="qualityResourceReports"
          :quality-score-text="qualityScoreText"
          :quality-status-text="qualityStatusText"
          :quality-status-type="qualityStatusType"
          :recent-feedback="recentFeedback"
          :update-summary="updateSummary"
          :warnings="warnings"
          @apply-path="applyToPath"
          @complete-run="markRunComplete"
          @jump-knowledge="jumpToKnowledgePoint"
        />
      </aside>
    </div>

    <EvidenceDrawer
      v-model:show="evidenceVisible"
      :resource="selectedEvidenceResource"
      :warnings="warnings"
      @jump-knowledge="jumpToKnowledgePoint"
      @jump-resource="jumpToResourceList"
    />
    <ResourceFeedbackPanel
      v-model:show="feedbackVisible"
      :resource="selectedFeedbackResource"
      :course-id="currentCourseId"
      :loading="feedbackLoading"
      @submit="submitFeedback"
    />
  </div>
</template>

<style scoped>
.agent-learning-view {
  display: grid;
  gap: 20px;
}

.hero-meta {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.agent-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 380px;
  gap: 20px;
  align-items: start;
}

.main-column {
  display: grid;
  gap: 20px;
  min-width: 0;
}

.side-column {
  min-width: 0;
}

@media (max-width: 1180px) {
  .agent-grid {
    grid-template-columns: 1fr;
  }
}
</style>
