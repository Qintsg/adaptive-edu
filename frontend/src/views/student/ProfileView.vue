<template>
  <div class="profile-view">
    <div v-if="loading" class="loading-container">
      <n-skeleton :rows="15" animated />
    </div>

    <template v-else>
      <!-- Empty state appears only when the student has not produced any usable profile signals yet. -->
      <div v-if="noAssessmentDone" class="assessment-empty-card">
        <div>
          <p class="empty-eyebrow">需要画像信号</p>
          <h3>完成初始测评后，画像会变得可解释</h3>
          <p>系统会结合能力测评、知识测评和学习轨迹生成画像，而不是只展示静态标签。</p>
        </div>
        <n-button type="primary" @click="$router.push('/student/assessment')">
          前往测评中心
        </n-button>
      </div>

      <!-- Header collects identity, learner tags, and the manual refresh entry point. -->
      <section class="profile-hero">
        <div class="hero-main">
          <n-avatar :size="64" class="user-avatar">
            {{ username.charAt(0).toUpperCase() }}
          </n-avatar>
          <div class="user-info">
            <p class="hero-eyebrow">学习画像</p>
            <h2>{{ username }} 的学习画像</h2>
            <p>基于学习数据、评测结果与知识追踪生成的个性化画像。</p>
            <div class="tags">
              <n-tag v-for="tag in learnerTags" :key="tag" :bordered="false">{{ tag }}</n-tag>
              <n-tag v-if="!learnerTags.length" type="info" :bordered="false">等待更多学习信号</n-tag>
            </div>
          </div>
        </div>
        <div class="hero-side">
          <div class="profile-score-card">
            <span>画像完整度</span>
            <strong>{{ profileCompleteness }}%</strong>
            <n-progress :percentage="profileCompleteness" :stroke-width="8" :show-text="false" />
          </div>
          <div class="profile-meta-card">
            <span>最近生成</span>
            <strong>{{ profileUpdatedLabel }}</strong>
            <em>{{ profileEvidenceLabel }}</em>
          </div>
          <n-button type="primary" class="refresh-btn" :loading="refreshing" @click="refreshProfile">
            <template #icon>
              <n-icon><Refresh /></n-icon>
            </template>
            刷新画像
          </n-button>
        </div>
      </section>

      <div class="metric-strip">
        <div class="metric-card">
          <span>画像完整度</span>
          <strong>{{ profileCompleteness }}%</strong>
          <em>{{ learnerTags.length ? '已形成标签' : '等待更多信号' }}</em>
        </div>
        <div class="metric-card">
          <span>能力均分</span>
          <strong>{{ abilityAverage }}%</strong>
          <em>{{ strongestAbility?.name || '暂无能力数据' }}</em>
        </div>
        <div class="metric-card">
          <span>掌握均值</span>
          <strong>{{ masteryAverage }}%</strong>
          <em>{{ learningFocusLabel }}</em>
        </div>
        <div class="metric-card warning">
          <span>薄弱项</span>
          <strong>{{ lowMasteryCount }}</strong>
          <em>{{ lowMasteryCount ? '需要优先突破' : '暂无明显短板' }}</em>
        </div>
        <div class="metric-card accent">
          <span>AI 建议</span>
          <strong>{{ aiSuggestions.length }}</strong>
          <em>{{ assessmentReady ? '可持续刷新' : '完成测评后生成' }}</em>
        </div>
      </div>

      <div class="profile-analysis-grid">
        <ProfileAbilityCard
          class="ability-card"
          :data="abilityData"
          empty-text="暂无能力数据，请先完成能力测评。"
        >
          <template #empty-action>
            <n-button type="primary" size="small" @click="$router.push('/student/assessment/ability')">
              前往能力测评
            </n-button>
          </template>
        </ProfileAbilityCard>

        <ProfileMasteryCard
          class="mastery-card"
          :data="masteryData"
          empty-text="暂无知识数据，请先完成知识测评。"
        >
          <template #weak-actions="{ items }">
            <div v-if="items.length" class="weak-action-list">
              <article v-for="item in items" :key="`weak-${item.pointId || item.name}`" class="weak-action-item">
                <div>
                  <strong>{{ item.name }}</strong>
                  <span>当前掌握度 {{ item.value }}%</span>
                </div>
                <div class="weak-action-buttons">
                  <n-button size="small" secondary @click="goToWeakPoint(item.pointId)">
                    <template #icon>
                      <n-icon><Document /></n-icon>
                    </template>
                    看图谱
                  </n-button>
                  <n-button size="small" type="primary" secondary @click="goToLearningPathForPoint(item.pointId)">
                    <template #icon>
                      <n-icon><ArrowRight /></n-icon>
                    </template>
                    去学习
                  </n-button>
                </div>
              </article>
            </div>
          </template>

          <div v-if="masteryData.length" class="mastery-chart-scroller" :style="{ maxHeight: masteryViewportHeight + 'px' }">
            <div ref="masteryChartRef" :style="{ height: masteryChartHeight + 'px', width: '100%' }"></div>
          </div>

          <template #empty-action>
            <n-button type="primary" size="small" @click="$router.push('/student/assessment/knowledge')">
              前往知识测评
            </n-button>
          </template>
        </ProfileMasteryCard>
        <!-- Summary text is optional because some courses only return structured chart data. -->
        <n-card v-if="profileSummary || profileWeakness || profileStrength" class="summary-card" shadow="hover">
          <template #header>
            <div class="card-header stacked">
              <div>
                <span class="card-eyebrow">画像解读</span>
                <strong>画像总结</strong>
              </div>
              <n-tag type="info" :bordered="false">{{ profileEvidenceLabel }}</n-tag>
            </div>
          </template>
          <div class="summary-layout" :class="{ 'single-summary': !(profileStrength || profileWeakness) }">
            <p v-if="profileSummary" class="summary-text">{{ profileSummary }}</p>
            <div v-if="profileStrength || profileWeakness" class="summary-lenses">
              <div v-if="profileStrength" class="summary-block strength-block">
                <n-tag type="success" :bordered="false" size="small">学习优势</n-tag>
                <p class="summary-strength">{{ profileStrength }}</p>
              </div>
              <div v-if="profileWeakness" class="summary-block weakness-block">
                <n-tag type="warning" :bordered="false" size="small">薄弱环节</n-tag>
                <p class="summary-weakness">{{ profileWeakness }}</p>
              </div>
            </div>
            <div v-if="profileSuggestion" class="summary-block suggestion-block">
              <n-tag type="info" :bordered="false" size="small">学习建议</n-tag>
              <p class="summary-suggestion">{{ profileSuggestion }}</p>
            </div>
          </div>
        </n-card>

        <!-- AI advice is intentionally isolated from the base profile so stale suggestions can retry safely. -->
        <n-card class="ai-card" shadow="hover">
          <template #header>
            <div class="card-header">
              <span><n-icon>
                  <MagicStick />
                </n-icon> AI 学习建议</span>
              <n-button v-if="assessmentReady" text :loading="aiLoading" @click="refreshAISuggestions">
                <template #icon>
                  <n-icon><Refresh /></n-icon>
                </template>
                刷新 AI 建议
              </n-button>
            </div>
          </template>
          <div v-if="!assessmentReady" class="chart-placeholder ai-placeholder">
            <n-icon>
              <DataAnalysis />
            </n-icon>
            <p>请先完成初始测评，系统才会生成 AI 学习建议。</p>
            <n-button type="primary" size="small" @click="$router.push('/student/assessment')">
              前往测评中心
            </n-button>
          </div>
          <div v-else-if="aiLoading" class="ai-loading">
            <n-progress :percentage="aiProgressPercent" :stroke-width="10" :show-text="true" status="" />
            <p class="ai-progress-stage">{{ aiProgressStageText }}</p>
          </div>
          <div v-else class="ai-content">
            <template v-if="aiLoadFailed">
              <n-alert type="warning" :closable="false" title="获取 AI 学习建议失败" show-icon />
              <div class="retry-row">
                <n-button type="primary" size="small" @click="loadAISuggestions">
                  重新获取
                </n-button>
              </div>
            </template>
            <template v-else>
              <!-- Suggestions are rendered as a merged flat list because the API may split them across fields. -->
              <p class="ai-lead">系统基于当前画像，推荐以下学习动作：</p>
              <p class="ai-evidence">{{ profileEvidenceLabel }}，生成时间：{{ profileUpdatedLabel }}</p>
              <div v-if="aiSuggestions.length" class="suggestion-grid">
                <article v-for="(suggestion, index) in aiSuggestions" :key="index" class="suggestion-card">
                  <span>{{ String(index + 1).padStart(2, '0') }}</span>
                  <p>{{ suggestion }}</p>
                </article>
              </div>
              <n-empty v-if="!aiSuggestions.length" description="暂无学习建议" />
            </template>
          </div>
        </n-card>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
/**
 * 学生学习画像视图。
 *
 * :Project: adaptive-edu
 * :File: ProfileView.vue
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import {
  ArrowRight24Regular as ArrowRight,
  Document24Regular as Document,
  ArrowSync24Regular as Refresh,
  DataBarVertical24Regular as DataAnalysis,
  Wand24Regular as MagicStick
} from '@vicons/fluent'

import ProfileAbilityCard from '@/components/profile/ProfileAbilityCard.vue'
import ProfileMasteryCard from '@/components/profile/ProfileMasteryCard.vue'
import { useProfileView } from './useProfileView'

const {
  abilityAverage,
  abilityData,
  aiLoadFailed,
  aiLoading,
  aiProgressPercent,
  aiProgressStageText,
  aiSuggestions,
  assessmentReady,
  goToLearningPathForPoint,
  goToWeakPoint,
  learnerTags,
  learningFocusLabel,
  loadAISuggestions,
  loading,
  lowMasteryCount,
  masteryAverage,
  masteryChartHeight,
  masteryChartRef,
  masteryData,
  masteryViewportHeight,
  noAssessmentDone,
  profileCompleteness,
  profileEvidenceLabel,
  profileStrength,
  profileSuggestion,
  profileSummary,
  profileUpdatedLabel,
  profileWeakness,
  refreshAISuggestions,
  refreshing,
  refreshProfile,
  strongestAbility,
  username,
} = useProfileView()
</script>

<style scoped src="./ProfileView.css"></style>
<style scoped src="./ProfileViewPanels.css"></style>
