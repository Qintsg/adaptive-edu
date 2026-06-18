<script setup lang="ts">
/**
 * 学生学习路径页。
 *
 * :Project: adaptive-edu
 * :File: LearningPathView.vue
 * :Author: Qintsg
 * :Date: 2026-06-14
 */
import { computed } from 'vue'
import { Clock24Regular as Clock } from '@vicons/fluent'

import AppIcon from '@/components/common/AppIcon.vue'
import PageHero from '@/components/common/PageHero.vue'
import SectionCard from '@/components/common/SectionCard.vue'
import {
  type LearningPathNodeModel
} from './learningPathModels'
import { useLearningPath } from './useLearningPath'

const {
  acceptAgentSuggestion,
  aiProgressPercentage,
  aiProgressStageText,
  agentSuggestion,
  agentSuggestionApplying,
  agentSuggestionLoading,
  assessmentHint,
  completedNodes,
  continueButtonLabel,
  courseStore,
  dismissAgentSuggestion,
  goToAssessment,
  goToAgentLearning,
  goToContinue,
  getNodeStatusText: getPathNodeStatusText,
  getNodeTagType: getPathNodeTagType,
  handleCompleteNode,
  handleSkipNode,
  isAiProgressRunning,
  loadError,
  loadLearningPath,
  loading,
  needAssessment,
  overview,
  pathNodes,
  progressPercent,
  remainingMinutesText,
  refreshPath,
  refreshingDescription,
  refreshingPath,
  restoreAgentSuggestion,
  reviewNode,
  selectedNode,
  selectedNodeLabel,
  selectedStage,
  selectNode,
  showRefreshingAnimation,
  stageGroups,
  startLearning,
  timelineRef,
  totalNodes,
  viewTestReport,
  visibleAgentSuggestion
} = useLearningPath()

const continueButtonIcon = computed(() => (overview.value.allCompleted ? 'ArrowLeft' : 'Guide'))
const overviewCardStatus = computed(() => {
  if (loadError.value) return 'error'
  if (loading.value && !showRefreshingAnimation.value) return 'loading'
  if (!courseStore.courseId) return 'empty'
  if (!pathNodes.value.length && !showRefreshingAnimation.value) return 'empty'
  return 'ready'
})
const timelineCardStatus = computed(() => {
  if (loadError.value) return 'error'
  if (loading.value && !showRefreshingAnimation.value) return 'loading'
  if (!pathNodes.value.length && !showRefreshingAnimation.value) return 'empty'
  return 'ready'
})
const overviewEmptyTitle = computed(() => {
  if (!courseStore.courseId) return '请先选择课程'
  if (needAssessment.value) return '请先完成初始评测'
  return '暂无路径概览'
})
const overviewEmptyDescription = computed(() => {
  if (!courseStore.courseId) return '选择课程后会显示学习路径总览。'
  if (needAssessment.value) return assessmentHint.value
  return '生成学习路径后，这里会展示完成率与剩余时长。'
})
const timelineEmptyTitle = computed(() => {
  if (!courseStore.courseId) return '请先选择课程'
  if (needAssessment.value) return '请先完成初始评测'
  return '暂无学习路径'
})
const timelineEmptyDescription = computed(() => {
  if (!courseStore.courseId) return '选择课程后会显示纵向阶段时间线。'
  if (needAssessment.value) return assessmentHint.value
  return '当前课程还没有可展示的学习节点。'
})
const continueActionDisabled = computed(() => {
  return !courseStore.courseId || loading.value || needAssessment.value || showRefreshingAnimation.value || !overview.value.continueNode
})
const selectedNodeStatusText = computed(() => selectedNode.value ? getPathNodeStatusText(selectedNode.value.learningStatus) : '')
const selectedNodeTagType = computed(() => selectedNode.value ? getPathNodeTagType(selectedNode.value.learningStatus) : 'default')
const timelineNodeTagType = (node: LearningPathNodeModel): 'success' | 'primary' | 'warning' | 'info' | 'error' | 'default' => getPathNodeTagType(node.learningStatus)
const timelineNodeStatusText = (node: LearningPathNodeModel): string => getPathNodeStatusText(node.learningStatus)

function timelineNodeIcon(node: LearningPathNodeModel): string {
  if (node.timelineStatus === 'completed') return 'CheckCircle'
  if (node.timelineStatus === 'locked') return 'Lock'
  if (node.learningStatus === 'skipped') return 'Warning'
  if (node.learningStatus === 'failed') return 'ErrorCircle'
  if (node.nodeTypeText === 'test') return 'Task'
  if (node.timelineStatus === 'current') return 'Guide'
  return 'Notebook'
}

function timelineNodeActionIcon(node: LearningPathNodeModel): string {
  if (node.timelineStatus === 'locked') return 'Lock'
  if (node.learningStatus === 'completed' && node.nodeTypeText === 'test') return 'Document'
  if (node.learningStatus === 'completed') return 'ArrowLeft'
  if (node.learningStatus === 'current' && node.nodeTypeText === 'test') return 'Task'
  if (node.learningStatus === 'current') return 'Guide'
  if (node.learningStatus === 'skipped') return 'Guide'
  return 'Notebook'
}

function timelineNodeActionText(node: LearningPathNodeModel): string {
  if (node.timelineStatus === 'locked') return '未解锁'
  if (node.learningStatus === 'completed' && node.nodeTypeText === 'test') return '查看报告'
  if (node.learningStatus === 'completed') return '复习'
  if (node.learningStatus === 'current' && node.nodeTypeText === 'test') return '进入测试'
  if (node.learningStatus === 'current') return '开始学习'
  if (node.learningStatus === 'skipped') return '返回学习'
  return '待开始'
}

function bindingActionText(binding: { suggestedNodeTitle: string; reasonText: string }): string {
  if (binding.suggestedNodeTitle) return binding.suggestedNodeTitle
  return binding.reasonText
}
</script>

<template>
  <div class="learning-path-view">
    <n-alert
      v-if="needAssessment"
      type="warning"
      :title="assessmentHint"
      show-icon
      :closable="false"
      class="assessment-alert"
    >
      <template #default>
        <n-button type="warning" text @click="goToAssessment">
          前往初始测评
        </n-button>
      </template>
    </n-alert>

    <PageHero
      eyebrow="学习路径"
      title="阶段时间线"
      description="按阶段推进当前课程节点，已完成节点会自动保留，后续任务会在刷新后重新编排。"
    >
      <template #meta>
        <div class="hero-meta">
          <n-tag :bordered="false">课程：{{ courseStore.courseName || '未选择' }}</n-tag>
          <n-tag :bordered="false">进度：{{ progressPercent }}%</n-tag>
          <n-tag :bordered="false">剩余：{{ remainingMinutesText }}</n-tag>
        </div>
      </template>
      <template #actions>
        <n-button
          :disabled="continueActionDisabled"
          :loading="showRefreshingAnimation"
          @click="goToContinue"
        >
          <template #icon>
            <AppIcon :name="continueButtonIcon" />
          </template>
          {{ continueButtonLabel }}
        </n-button>
        <n-button
          type="primary"
          secondary
          :disabled="!courseStore.courseId || needAssessment || showRefreshingAnimation"
          :loading="refreshingPath"
          @click="refreshPath"
        >
          <template #icon>
            <AppIcon name="ArrowSync" />
          </template>
          刷新路径
        </n-button>
      </template>
    </PageHero>

    <SectionCard
      title="路径总览"
      description="完成率、剩余时长和当前推进节点。"
      :status="overviewCardStatus"
      :empty-title="overviewEmptyTitle"
      :empty-description="overviewEmptyDescription"
      error-title="路径总览加载失败"
      error-description="请检查网络后重新加载学习路径。"
      :skeleton-rows="4"
      @retry="loadLearningPath"
    >
      <template #emptyAction>
        <div class="overview-empty-actions">
          <n-button type="primary" secondary @click="goToAssessment">
            前往初始评测
          </n-button>
          <n-button tertiary @click="loadLearningPath">
            重新加载
          </n-button>
        </div>
      </template>
      <div class="overview-band">
        <div class="overview-ring">
          <n-progress type="circle" :percentage="progressPercent" :width="112" :stroke-width="10" />
          <div class="overview-ring__copy">
            <strong>{{ progressPercent }}%</strong>
            <span>完成率</span>
          </div>
        </div>
        <div class="overview-stats">
          <article class="overview-stat">
            <strong>{{ completedNodes }}</strong>
            <span>已完成节点</span>
          </article>
          <article class="overview-stat">
            <strong>{{ totalNodes }}</strong>
            <span>总节点</span>
          </article>
          <article class="overview-stat">
            <strong>{{ remainingMinutesText }}</strong>
            <span>预计剩余</span>
          </article>
          <article class="overview-stat">
            <strong>{{ selectedStage?.titleText || '等待选择' }}</strong>
            <span>当前阶段</span>
          </article>
        </div>
        <div class="overview-action">
          <p class="overview-action__eyebrow">当前推进</p>
          <h3>{{ overview.continueNode ? overview.continueNode.titleText : '尚未生成路径' }}</h3>
          <p>{{ overview.continueNode ? overview.continueNode.descriptionText : '完成初始测评后即可生成个性化学习路径。' }}</p>
          <div class="overview-action__footer">
            <n-tag :bordered="false">
              {{ overview.allCompleted ? '路径已完成' : '可继续推进' }}
            </n-tag>
            <span v-if="selectedNodeLabel">{{ selectedNodeLabel }}</span>
          </div>
        </div>
      </div>
    </SectionCard>

    <div class="learning-path-layout">
      <SectionCard
        title="阶段时间线"
        description="每个阶段按纵向时间线展开，点击节点即可查看详情。"
        :status="timelineCardStatus"
        :empty-title="timelineEmptyTitle"
        :empty-description="timelineEmptyDescription"
        error-title="路径加载失败"
        error-description="当前路径读取失败，请稍后重试。"
        :skeleton-rows="6"
        @retry="loadLearningPath"
      >
        <template #emptyAction>
          <div class="timeline-empty-actions">
            <n-button type="primary" secondary @click="goToAssessment">
              前往初始评测
            </n-button>
            <n-button tertiary @click="loadLearningPath">
              重新加载
            </n-button>
          </div>
        </template>

        <div v-if="showRefreshingAnimation" class="refreshing-panel">
          <div class="refreshing-panel__ring">
            <n-progress type="circle" :percentage="aiProgressPercentage" :width="92" :stroke-width="10" />
          </div>
          <div class="refreshing-panel__copy">
            <p class="refreshing-panel__eyebrow">阶段进度</p>
            <h3>{{ aiProgressStageText }}</h3>
            <p>{{ refreshingDescription }}</p>
            <div class="refreshing-panel__meta">
              <n-tag :bordered="false">已完成 {{ completedNodes }} 个节点将保留</n-tag>
              <n-tag :bordered="false">AI 进度 {{ aiProgressPercentage }}%</n-tag>
            </div>
            <n-button v-if="!refreshingPath && !isAiProgressRunning" secondary @click="loadLearningPath">
              刷新查看
            </n-button>
          </div>
        </div>

        <div v-else class="timeline-stack" ref="timelineRef">
          <section
            v-for="stage in stageGroups"
            :key="stage.stageId"
            class="stage-group"
            :class="{ active: selectedStage?.stageId === stage.stageId }"
          >
            <div class="stage-header">
              <div class="stage-header__copy">
                <p class="stage-eyebrow">{{ stage.titleText }}</p>
                <h3>{{ stage.summaryText }}</h3>
              </div>
              <div class="stage-header__meta">
                <n-tag :bordered="false">{{ stage.nodeCount }} 节点</n-tag>
                <n-tag type="success" :bordered="false">{{ stage.progressPercent }}%</n-tag>
              </div>
            </div>
            <n-progress class="stage-progress" :percentage="stage.progressPercent" :stroke-width="8" />
            <div class="node-list">
              <button
                v-for="node in stage.nodes"
                :key="node.nodeId"
                :data-node-id="node.nodeId"
                class="timeline-node"
                :class="[
                  `timeline-node--${node.timelineStatus}`,
                  { active: selectedNode?.nodeId === node.nodeId, inserted: node.isInserted }
                ]"
                type="button"
                @click="selectNode(node)"
              >
                <span class="timeline-node__rail">
                  <span class="timeline-node__dot">
                    <AppIcon :name="timelineNodeIcon(node)" />
                  </span>
                </span>
                <span class="timeline-node__body">
                  <span class="timeline-node__title-row">
                    <strong>{{ node.titleText }}</strong>
                    <n-tag :type="timelineNodeTagType(node)" size="small" :bordered="false">
                      {{ timelineNodeStatusText(node) }}
                    </n-tag>
                    <n-tag v-if="node.nodeTypeText === 'test'" type="warning" size="small" :bordered="false">
                      阶段测试
                    </n-tag>
                    <n-tag v-if="node.isInserted" size="small" :bordered="false">
                      插入节点
                    </n-tag>
                  </span>
                  <span class="timeline-node__desc">{{ node.descriptionText }}</span>
                  <span class="timeline-node__meta">
                    <span>{{ node.durationMinutes }} 分钟</span>
                    <span>{{ node.taskCount }} 个任务</span>
                    <span v-if="node.pointName">{{ node.pointName }}</span>
                  </span>
                </span>
                <span class="timeline-node__action">
                  <AppIcon :name="timelineNodeActionIcon(node)" />
                  <span>{{ timelineNodeActionText(node) }}</span>
                </span>
              </button>
            </div>
          </section>
        </div>
      </SectionCard>

      <aside class="learning-path-sidebar">
        <SectionCard title="节点详情" description="查看当前选中节点的目标、说明和操作。">
          <template v-if="selectedNode">
            <div class="detail-card">
              <div class="detail-card__head">
                <div>
                  <p class="detail-card__eyebrow">{{ selectedStage?.titleText || '学习节点' }}</p>
                  <h3>{{ selectedNode.titleText }}</h3>
                </div>
                <div class="detail-card__tags">
                  <n-tag :type="selectedNodeTagType" :bordered="false">{{ selectedNodeStatusText }}</n-tag>
                  <n-tag v-if="selectedNode.nodeTypeText === 'test'" type="warning" :bordered="false">阶段测试</n-tag>
                  <n-tag v-else :bordered="false">学习节点</n-tag>
                </div>
              </div>
              <div class="detail-meta">
                <span><n-icon><Clock /></n-icon> 预计 {{ selectedNode.durationMinutes }} 分钟</span>
                <span v-if="selectedNode.pointName">{{ selectedNode.pointName }}</span>
                <span>{{ selectedNode.taskCount }} 个任务</span>
              </div>
              <p class="detail-desc">{{ selectedNode.goalText || selectedNode.descriptionText }}</p>
              <p v-if="selectedNode.criterionText" class="detail-desc detail-desc--muted">{{ selectedNode.criterionText }}</p>
              <div v-if="selectedNode.suggestionText" class="detail-suggestion">
                <AppIcon name="Sparkle" />
                <span>{{ selectedNode.suggestionText }}</span>
              </div>
              <div class="detail-actions">
                <n-button
                  v-if="selectedNode.learningStatus === 'current' && selectedNode.nodeTypeText === 'test'"
                  type="warning"
                  @click="startLearning(selectedNode)"
                >
                  <template #icon>
                    <AppIcon name="Task" />
                  </template>
                  开始测试
                </n-button>
                <n-button
                  v-else-if="selectedNode.learningStatus === 'current'"
                  type="primary"
                  @click="startLearning(selectedNode)"
                >
                  <template #icon>
                    <AppIcon :name="'Guide'" />
                  </template>
                  开始学习
                </n-button>
                <n-button
                  v-if="selectedNode.learningStatus === 'current' && selectedNode.nodeTypeText !== 'test'"
                  secondary
                  @click="handleCompleteNode(selectedNode)"
                >
                  <template #icon>
                    <AppIcon name="CheckCircle" />
                  </template>
                  标记完成
                </n-button>
                <n-button
                  v-if="selectedNode.learningStatus === 'current'"
                  secondary
                  @click="handleSkipNode(selectedNode)"
                >
                  <template #icon>
                    <AppIcon name="Warning" />
                  </template>
                  跳过
                </n-button>
                <n-button
                  v-else-if="selectedNode.learningStatus === 'completed' && selectedNode.nodeTypeText === 'test'"
                  secondary
                  @click="viewTestReport(selectedNode)"
                >
                  <template #icon>
                    <AppIcon name="Document" />
                  </template>
                  查看报告
                </n-button>
                <n-button
                  v-else-if="selectedNode.learningStatus === 'completed'"
                  @click="reviewNode(selectedNode)"
                >
                  <template #icon>
                    <AppIcon name="ArrowLeft" />
                  </template>
                  复习巩固
                </n-button>
                <n-button
                  v-else-if="selectedNode.learningStatus === 'skipped'"
                  secondary
                  @click="startLearning(selectedNode)"
                >
                  <template #icon>
                    <AppIcon name="Guide" />
                  </template>
                  返回学习
                </n-button>
                <n-button v-else disabled>
                  <template #icon>
                    <AppIcon name="Lock" />
                  </template>
                  待解锁
                </n-button>
              </div>
            </div>
          </template>
          <n-empty v-else description="点击时间线中的节点即可查看详情。" />
        </SectionCard>

        <SectionCard title="Agent 绑定建议" description="来自最新学习包的路径绑定建议，接受后会直接写回路径。">
          <div v-if="agentSuggestionLoading" class="agent-loading">
            <n-skeleton :rows="5" animated />
          </div>
          <div v-else-if="visibleAgentSuggestion" class="agent-suggestion">
            <div class="agent-suggestion__head">
              <div>
                <p class="agent-suggestion__eyebrow">运行 #{{ visibleAgentSuggestion.runId }}</p>
                <h3>{{ visibleAgentSuggestion.titleText }}</h3>
              </div>
              <div class="agent-suggestion__tags">
                <n-tag :type="visibleAgentSuggestion.applied ? 'success' : 'info'" :bordered="false">
                  {{ visibleAgentSuggestion.applied ? '已应用' : '待应用' }}
                </n-tag>
                <n-tag :bordered="false">{{ visibleAgentSuggestion.resourceCount }} 个资源</n-tag>
              </div>
            </div>
            <p class="agent-suggestion__summary">{{ visibleAgentSuggestion.summaryText }}</p>
            <div class="agent-suggestion__meta">
              <n-tag size="small" :bordered="false">候选 {{ visibleAgentSuggestion.candidateCount }}</n-tag>
              <n-tag size="small" :bordered="false">绑定 {{ visibleAgentSuggestion.bindingCount }}</n-tag>
              <n-tag
                v-if="visibleAgentSuggestion.warnings.length"
                size="small"
                type="warning"
                :bordered="false"
              >
                {{ visibleAgentSuggestion.warnings[0] }}
              </n-tag>
            </div>
            <div class="agent-binding-list">
              <article
                v-for="binding in visibleAgentSuggestion.bindings"
                :key="`${binding.resourceId || binding.titleText}-${binding.suggestedNodeId || binding.suggestedNodeTitle}`"
                class="agent-binding-item"
              >
                <div class="agent-binding-item__head">
                  <strong>{{ binding.titleText }}</strong>
                  <n-tag size="small" :bordered="false">
                    {{ binding.resourceType || 'resource' }}
                  </n-tag>
                </div>
                <p>{{ binding.reasonText }}</p>
                <span>{{ bindingActionText(binding) }}</span>
              </article>
            </div>
            <div class="agent-suggestion__actions">
              <n-button
                type="primary"
                :loading="agentSuggestionApplying"
                :disabled="visibleAgentSuggestion.applied || visibleAgentSuggestion.status !== 'completed'"
                @click="acceptAgentSuggestion"
              >
                <template #icon>
                  <AppIcon name="Guide" />
                </template>
                接受建议
              </n-button>
              <n-button
                secondary
                :disabled="visibleAgentSuggestion.applied"
                @click="dismissAgentSuggestion"
              >
                <template #icon>
                  <AppIcon name="Warning" />
                </template>
                忽略
              </n-button>
            </div>
          </div>
          <div v-else-if="agentSuggestion" class="agent-suggestion-dismissed">
            <n-empty description="本次 Agent 绑定建议已忽略。">
              <template #extra>
                <div class="agent-suggestion-dismissed__actions">
                  <n-button secondary @click="restoreAgentSuggestion">
                    <template #icon>
                      <AppIcon name="ArrowSync" />
                    </template>
                    重新显示
                  </n-button>
                  <n-button type="primary" secondary @click="goToAgentLearning">
                    <template #icon>
                      <AppIcon name="Bot" />
                    </template>
                    打开 Agent 学习页
                  </n-button>
                </div>
              </template>
            </n-empty>
          </div>
          <n-empty v-else description="生成学习包后，这里会显示可应用到路径的建议。">
            <template #extra>
              <n-button type="primary" secondary @click="goToAgentLearning">
                <template #icon>
                  <AppIcon name="Bot" />
                </template>
                打开 Agent 学习页
              </n-button>
            </template>
          </n-empty>
        </SectionCard>
      </aside>
    </div>
  </div>
</template>

<style scoped src="./LearningPathView.css"></style>
