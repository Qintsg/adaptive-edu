<script setup lang="ts">
/**
 * Agent 学习页运行、质量与效果闭环侧栏。
 *
 * :Project: adaptive-edu
 * :File: AgentLearningInsightSection.vue
 * :Author: Qintsg
 * :Date: 2026-11-05
 */
import { computed } from 'vue'

import AgentRunTimeline from '@/components/agent/AgentRunTimeline.vue'
import AIMetaBadge from '@/components/common/AIMetaBadge.vue'
import AppIcon from '@/components/common/AppIcon.vue'
import SectionCard from '@/components/common/SectionCard.vue'
import type {
  AgentPathBindingSuggestion,
  AgentProgressEvent,
  AITaskRecord,
  AgentQualityReport,
  LearningPackageResult
} from '@/api/student/agent'

import {
  formatAgentDuration,
  formatAgentQualityScore,
  getAgentDifficultyText,
  getAgentQualityStatusText,
  getAgentQualityCheckText,
  getAgentQualityTagType,
  getAgentResourceTypeText,
  getAgentUsefulnessText,
  normalizeNumber,
  type AgentLearningEffectSummary,
  type AgentLearningRecentFeedbackItem,
  type AgentLearningResourceQualityCheck,
  type AgentLearningResourceQualityReport,
  type AgentLearningUpdateSummary
} from './agentLearningModels'
import {
  NAlert,
  NButton,
  NEmpty,
  NProgress,
  NRate,
  NTag
} from 'naive-ui'

const props = defineProps<{
  applyingPath: boolean
  effectSummary: AgentLearningEffectSummary
  packageResult: LearningPackageResult | null
  packageTaskEvents: AgentProgressEvent[]
  packageTaskMode: string
  restoredTask: AITaskRecord | null
  pathBindings: AgentPathBindingSuggestion[]
  qualityReport: AgentQualityReport | null
  qualityResourceReports: AgentLearningResourceQualityReport[]
  qualityScoreText: string
  qualityStatusText: string
  qualityStatusType: 'default' | 'info' | 'success' | 'warning' | 'error'
  recentFeedback: AgentLearningRecentFeedbackItem[]
  updateSummary: AgentLearningUpdateSummary
  warnings: string[]
}>()

const emit = defineEmits<{
  applyPath: []
  completeRun: []
  jumpKnowledge: [pointId: number, pointName: string]
}>()

const qualityPercentage = computed(() => normalizePercent(props.qualityReport?.score ?? 0))
const completionPercentage = computed(() => normalizePercent(props.effectSummary.completion_rate))
const missingTypeLabels = computed(() => (props.qualityReport?.missing_types || []).map(getAgentResourceTypeText))
const visibleProgressEvents = computed(() => props.packageTaskEvents.length ? props.packageTaskEvents : props.packageResult?.progress_events || [])
const isHttpFallbackMode = computed(() => props.packageTaskMode === 'http_fallback')
const restoredTaskMessage = computed(() => {
  if (!props.restoredTask) return ''
  if (props.restoredTask.status === 'completed') return `已恢复上次完成的学习包任务 #${props.restoredTask.task_id}`
  if (props.restoredTask.status === 'failed') return props.restoredTask.error_message || '最近一次学习包任务失败'
  if (props.restoredTask.status === 'running') return `任务 #${props.restoredTask.task_id} 仍显示为运行中，可刷新资源查看最新结果`
  return ''
})
const restoredTaskAlertType = computed<'success' | 'warning' | 'error'>(() => {
  if (props.restoredTask?.status === 'completed') return 'success'
  if (props.restoredTask?.status === 'failed') return 'error'
  return 'warning'
})

/**
 * 将 0-1 或 0-100 的分值规整为百分比。
 *
 * :param value: 原始数值。
 * :returns: 百分比。
 */
function normalizePercent(value: unknown): number {
  const numberValue = normalizeNumber(value)
  return Math.round(numberValue <= 1 ? numberValue * 100 : numberValue)
}

/**
 * 获取质量检查状态。
 *
 * :param check: 检查项。
 * :returns: 标签类型。
 */
function getCheckTagType(check: AgentLearningResourceQualityCheck): 'success' | 'warning' | 'error' {
  if (check.passed) return 'success'
  return check.warning_only ? 'warning' : 'error'
}
</script>

<template>
  <div class="insight-stack">
    <SectionCard title="运行轨迹" description="查看资源生成的各个阶段和处理结果。">
      <n-alert
        v-if="restoredTaskMessage"
        :type="restoredTaskAlertType"
        title="任务恢复"
        :closable="false"
        class="timeline-mode-alert"
      >
        {{ restoredTaskMessage }}
      </n-alert>
      <n-alert v-if="isHttpFallbackMode" type="warning" title="连接已切换" :closable="false" class="timeline-mode-alert">
        实时连接中断，生成任务将继续执行。完成后会显示资源与处理结果。
      </n-alert>
      <AgentRunTimeline
        :trace="packageResult?.agent_trace || []"
        :progress-events="visibleProgressEvents"
      />
    </SectionCard>

    <SectionCard title="质量报告" description="查看资源的内容结构、课程证据和类型检查结果。">
      <n-empty v-if="!qualityReport" description="生成资源包后显示质量报告。" />
      <div v-else class="quality-panel">
        <div class="quality-summary">
          <n-progress type="circle" :percentage="qualityPercentage" :width="86" :stroke-width="8" />
          <div>
            <div class="quality-status-row">
              <n-tag :type="qualityStatusType" :bordered="false">{{ qualityStatusText }}</n-tag>
              <AIMetaBadge :meta="packageResult?.ai_meta" compact />
            </div>
            <strong>质量分 {{ qualityScoreText }}</strong>
            <span>{{ qualityReport.resource_count }} 个资源参与校验</span>
          </div>
        </div>

        <n-alert v-if="warnings.length" type="warning" title="生成提示" :closable="false">
          <ul class="plain-list">
            <li v-for="warning in warnings" :key="warning">{{ warning }}</li>
          </ul>
        </n-alert>
        <n-alert v-if="qualityReport.errors.length" type="error" title="质量错误" :closable="false">
          <ul class="plain-list">
            <li v-for="errorText in qualityReport.errors" :key="errorText">{{ errorText }}</li>
          </ul>
        </n-alert>

        <div v-if="missingTypeLabels.length" class="missing-types">
          <span>缺失资源类型</span>
          <n-tag v-for="label in missingTypeLabels" :key="label" type="warning" :bordered="false">
            {{ label }}
          </n-tag>
        </div>

        <div class="quality-resource-list">
          <article v-for="report in qualityResourceReports" :key="report.resource_id" class="quality-resource-item">
            <div class="quality-resource-header">
              <div>
                <strong>{{ report.title }}</strong>
                <span>{{ getAgentResourceTypeText(report.resource_type) }}</span>
              </div>
              <n-tag :type="getAgentQualityTagType(report.status)" size="small" :bordered="false">
                {{ getAgentQualityStatusText(report.status) }} · {{ formatAgentQualityScore(report.score) }}
              </n-tag>
            </div>
            <div class="quality-checks">
              <n-tag
                v-for="check in report.checks"
                :key="`${report.resource_id}-${check.name}`"
                :type="getCheckTagType(check)"
                size="small"
                :bordered="false"
              >
                {{ getAgentQualityCheckText(check.name) }}
              </n-tag>
            </div>
            <p v-if="report.warnings.length || report.errors.length" class="quality-resource-message">
              {{ [...report.errors, ...report.warnings][0] }}
            </p>
          </article>
        </div>
      </div>
    </SectionCard>

    <SectionCard title="路径绑定" description="生成资源优先绑定到相同知识点节点。">
      <n-empty v-if="!pathBindings.length" description="生成资源包后显示路径建议。" />
      <div v-else class="binding-list">
        <article v-for="binding in pathBindings" :key="binding.resource_id" class="binding-item">
          <strong>{{ binding.title }}</strong>
          <p>{{ binding.suggested_node_title || '将插入补充节点' }}</p>
          <span>{{ binding.reason }}</span>
        </article>
      </div>
      <n-button
        type="primary"
        block
        :disabled="!packageResult"
        :loading="applyingPath"
        class="path-action"
        @click="emit('applyPath')"
      >
        <template #icon><AppIcon name="Guide" /></template>
        应用到学习路径
      </n-button>
      <n-button block :disabled="!packageResult" class="path-action" @click="emit('completeRun')">
        标记本次学习完成
      </n-button>
    </SectionCard>

    <SectionCard title="效果摘要" description="反馈会回写资源状态，并成为下一轮画像和路径刷新输入。">
      <div class="effect-grid">
        <div>
          <strong>{{ effectSummary.resource_count }}</strong>
          <span>生成资源</span>
        </div>
        <div>
          <strong>{{ effectSummary.completed_count }}</strong>
          <span>已完成</span>
        </div>
        <div>
          <strong>{{ effectSummary.average_rating || 0 }}</strong>
          <span>平均评分</span>
        </div>
        <div>
          <strong>{{ completionPercentage }}%</strong>
          <span>完成率</span>
        </div>
      </div>

      <div class="update-summary">
        <p>{{ updateSummary.profile_update }}</p>
        <p>{{ updateSummary.path_update }}</p>
        <div v-if="updateSummary.affected_knowledge_points.length" class="affected-points">
          <n-tag
            v-for="point in updateSummary.affected_knowledge_points"
            :key="point.knowledge_point_id"
            type="info"
            :bordered="false"
            class="affected-point"
            @click="emit('jumpKnowledge', point.knowledge_point_id, point.knowledge_point_name)"
          >
            {{ point.knowledge_point_name }} · {{ normalizePercent(point.current_mastery) }}%
          </n-tag>
        </div>
      </div>

      <div v-if="recentFeedback.length" class="feedback-list">
        <article v-for="feedback in recentFeedback" :key="feedback.feedback_id" class="feedback-item">
          <div class="feedback-title-row">
            <strong>{{ feedback.resource_title }}</strong>
            <n-rate :value="feedback.rating || 0" readonly size="small" />
          </div>
          <div class="feedback-meta">
            <n-tag size="small" :bordered="false" :type="feedback.completed ? 'success' : 'warning'">
              {{ feedback.completed ? '已完成' : '学习中' }}
            </n-tag>
            <span>{{ getAgentUsefulnessText(feedback.usefulness) }}</span>
            <span>{{ getAgentDifficultyText(feedback.difficulty) }}</span>
            <span>{{ formatAgentDuration(feedback.time_spent_seconds) }}</span>
          </div>
          <p v-if="feedback.feedback">{{ feedback.feedback }}</p>
        </article>
      </div>
    </SectionCard>
  </div>
</template>

<style scoped>
.insight-stack {
  display: grid;
  gap: 20px;
}

.timeline-mode-alert {
  margin-bottom: 14px;
}

.quality-panel {
  display: grid;
  gap: 14px;
}

.quality-summary {
  display: flex;
  gap: 14px;
  align-items: center;
}

.quality-summary div {
  display: grid;
  gap: 6px;
}

.quality-status-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.quality-summary strong {
  color: var(--text-primary);
  font-size: 18px;
}

.quality-summary span,
.missing-types span {
  color: var(--text-secondary);
  font-size: 13px;
}

.plain-list {
  margin: 0;
  padding-left: 18px;
}

.missing-types,
.quality-checks,
.affected-points,
.feedback-meta {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  align-items: center;
}

.quality-resource-list,
.binding-list,
.feedback-list {
  display: grid;
  gap: 10px;
}

.quality-resource-item,
.binding-item,
.feedback-item,
.effect-grid div,
.update-summary {
  padding: 12px;
  border-radius: 8px;
  background: var(--bg-soft);
}

.quality-resource-header,
.feedback-title-row {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  align-items: flex-start;
}

.quality-resource-header div {
  display: grid;
  gap: 4px;
  min-width: 0;
}

.quality-resource-header strong,
.binding-item strong,
.feedback-title-row strong {
  color: var(--text-primary);
}

.quality-resource-header span,
.binding-item p,
.binding-item span,
.feedback-meta,
.feedback-item p,
.update-summary p {
  color: var(--text-secondary);
  font-size: 13px;
  line-height: 1.5;
}

.quality-resource-message,
.binding-item p,
.binding-item span,
.feedback-item p,
.update-summary p {
  margin: 6px 0 0;
}

.path-action {
  margin-top: 12px;
}

.effect-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 10px;
  margin-bottom: 12px;
}

.effect-grid div {
  display: grid;
  place-items: center;
  gap: 4px;
}

.effect-grid strong {
  color: var(--text-primary);
  font-size: 20px;
}

.effect-grid span {
  color: var(--text-secondary);
  font-size: 12px;
}

.affected-points,
.feedback-list {
  margin-top: 10px;
}

.affected-point {
  cursor: pointer;
}

@media (max-width: 820px) {
  .effect-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}
</style>
