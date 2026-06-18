<template>
  <div class="student-profile-view">
    <n-spin :show="loading">
      <n-page-header @back="goBack">
        <template #title>
          学生画像 - {{ studentInfo.displayName || '加载中...' }}
        </template>
        <template #extra>
          <n-button type="primary" :loading="refreshing" @click="handleRefreshProfile">
            <template #icon>
              <AppIcon name="ArrowSync" />
            </template>
            刷新画像
          </n-button>
        </template>
      </n-page-header>

      <template v-if="!loading">
        <section class="profile-hero">
          <div class="hero-main">
            <n-avatar :size="64" class="student-avatar">
              {{ (studentInfo.displayName || '学').charAt(0).toUpperCase() }}
            </n-avatar>
            <div class="student-meta">
              <p class="hero-eyebrow">Learner profile</p>
              <h3>{{ studentInfo.displayName || studentInfo.username || '未知学生' }}</h3>
              <p>教师视角基于同一套学生画像结构展示，课程上下文为 {{ profileCourseName }}。</p>
              <div class="meta-tags">
                <n-tag v-if="studentInfo.studentCode" size="small">学号: {{ studentInfo.studentCode }}</n-tag>
                <n-tag type="info" size="small">答题数: {{ answerStats.totalCount || 0 }}</n-tag>
                <n-tag :type="answerStats.accuracyPercentage >= 60 ? 'success' : 'warning'" size="small">
                  正确率: {{ answerStats.accuracyPercentage || 0 }}%
                </n-tag>
                <n-tag v-if="profileEvidenceLabel" type="success" size="small" :bordered="false">
                  {{ profileEvidenceLabel }}
                </n-tag>
              </div>
            </div>
          </div>
          <div class="profile-meta-card">
            <span>最近生成</span>
            <strong>{{ profileUpdatedLabel }}</strong>
            <em>掌握均值 {{ masteryAverage }}% / 薄弱项 {{ lowMasteryCount }} 个</em>
          </div>
        </section>

        <div class="metric-strip">
          <div class="metric-card">
            <span>能力均分</span>
            <strong>{{ abilityAverage }}%</strong>
            <em>{{ strongestAbility?.name || '暂无能力数据' }}</em>
          </div>
          <div class="metric-card">
            <span>掌握均值</span>
            <strong>{{ masteryAverage }}%</strong>
            <em>{{ masteryData.length }} 个知识点</em>
          </div>
          <div class="metric-card warning">
            <span>薄弱项</span>
            <strong>{{ lowMasteryCount }}</strong>
            <em>{{ lowMasteryCount ? '需要优先跟进' : '暂无明显短板' }}</em>
          </div>
          <div class="metric-card">
            <span>答题正确率</span>
            <strong>{{ answerStats.accuracyPercentage }}%</strong>
            <em>{{ answerStats.correctCount }} / {{ answerStats.totalCount }} 题</em>
          </div>
        </div>

        <n-grid :cols="2" :x-gap="20" :y-gap="20" responsive="screen" class="content-row">
          <n-grid-item>
            <ProfileAbilityCard :data="abilityData" empty-text="该学生暂无能力评测数据" />
          </n-grid-item>

          <n-grid-item>
            <ProfileMasteryCard :data="masteryData" empty-text="该学生暂无知识掌握度数据">
              <div v-if="masteryData.length" class="mastery-list">
                <div v-for="item in masteryData" :key="item.pointId || item.name" class="mastery-item">
                  <div class="mastery-label">
                    <span>{{ item.name }}</span>
                    <span>{{ item.value }}%</span>
                  </div>
                  <n-progress :percentage="item.value" :stroke-width="10" :color="getProgressColor(item.value)" />
                </div>
              </div>
            </ProfileMasteryCard>
          </n-grid-item>
        </n-grid>

        <n-card v-if="profileSummary || profileWeakness || profileSuggestion" shadow="hover" class="summary-card">
          <template #header>
            <div class="card-header">
              <span>画像总结</span>
              <n-tag type="info" :bordered="false">{{ profileEvidenceLabel }}</n-tag>
            </div>
          </template>
          <div class="summary-grid">
            <p v-if="profileSummary" class="summary-text">{{ profileSummary }}</p>
            <div v-if="profileWeakness" class="summary-block weakness-block">
              <n-tag type="warning" :bordered="false" size="small">薄弱环节</n-tag>
              <p>{{ profileWeakness }}</p>
            </div>
            <div v-if="profileSuggestion" class="summary-block suggestion-block">
              <n-tag type="info" :bordered="false" size="small">学习建议</n-tag>
              <p>{{ profileSuggestion }}</p>
            </div>
          </div>
        </n-card>

        <n-card shadow="hover" class="learning-card">
          <template #header>
            <div class="card-header">
              <span>画像变化历史</span>
            </div>
          </template>
          <n-timeline v-if="historyRecords.length">
            <n-timeline-item
              v-for="record in historyRecords"
              :key="record.recordId"
              :time="record.timeText"
              placement="top"
            >
              <n-card shadow="never" class="timeline-card">
                <p>{{ record.contentText }}</p>
                <n-tag size="small" type="info">平均掌握度: {{ record.avgMasteryPercent }}%</n-tag>
              </n-card>
            </n-timeline-item>
          </n-timeline>
          <n-empty v-else description="暂无画像历史记录" :image-size="60" />
        </n-card>
      </template>
    </n-spin>
  </div>
</template>

<script setup lang="ts">
/**
 * 教师端学生画像视图。
 *
 * :Project: adaptive-edu
 * :File: StudentProfileView.vue
 * :Author: Qintsg
 * :Date: 2026-06-17
 */
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import AppIcon from '@/components/common/AppIcon.vue'
import ProfileAbilityCard from '@/components/profile/ProfileAbilityCard.vue'
import ProfileMasteryCard from '@/components/profile/ProfileMasteryCard.vue'
import request from '@/api/index'
import { getStudentProfileDetail } from '@/api/teacher/class'
import { appDialog, appMessage } from '@/utils/feedback'
import {
  buildDefaultProfileSnapshot,
  getProgressColor,
  normalizeNumber,
  normalizeProfilePayload,
  normalizeText,
  type ProfileSnapshotModel
} from '@/views/student/profileModels'
import { asRecord, extractList, formatDateTime, normalizeIdentifier } from './teacherViewUtils'

interface StudentInfo {
  userId: string
  displayName: string
  username: string
  studentCode: string
}

interface HistoryRecord {
  recordId: string
  contentText: string
  timeText: string
  avgMasteryPercent: number
}

interface AnswerStats {
  totalCount: number
  correctCount: number
  accuracyPercentage: number
}

const router = useRouter()
const route = useRoute()
const currentStudentId = computed(() => String(normalizeIdentifier(route.params.studentId) ?? ''))
const currentClassId = computed(() => normalizeIdentifier(route.params.classId ?? route.query.classId))
const currentCourseId = computed(() => normalizeIdentifier(route.query.course_id ?? route.query.courseId))
const loading = ref(true)
const refreshing = ref(false)
const studentInfo = reactive<StudentInfo>({ userId: '', displayName: '', username: '', studentCode: '' })
const profileSnapshot = ref<ProfileSnapshotModel>(buildDefaultProfileSnapshot())
const historyRecords = ref<HistoryRecord[]>([])
const answerStats = reactive<AnswerStats>({ totalCount: 0, correctCount: 0, accuracyPercentage: 0 })

const abilityData = computed(() => profileSnapshot.value.abilityEntries.map((entry) => ({
  name: entry.abilityName,
  value: entry.scoreValue
})))
const masteryData = computed(() => profileSnapshot.value.masteryEntries.map((entry) => ({
  pointId: entry.pointId,
  name: entry.pointName,
  value: entry.masteryPercent
})))
const profileSummary = computed(() => profileSnapshot.value.summaryText)
const profileWeakness = computed(() => profileSnapshot.value.weaknessText)
const profileSuggestion = computed(() => profileSnapshot.value.suggestionText)
const abilityAverage = computed(() => averagePercent(abilityData.value.map((item) => item.value)))
const masteryAverage = computed(() => averagePercent(masteryData.value.map((item) => item.value)))
const lowMasteryCount = computed(() => masteryData.value.filter((item) => item.value < 60).length)
const strongestAbility = computed(() => [...abilityData.value].sort((left, right) => right.value - left.value)[0] || null)
const profileCourseName = computed(() => normalizeText(route.query.course_name) || '当前课程')
const profileEvidenceLabel = computed(() => {
  const meta = profileSnapshot.value.evidenceMeta
  const parts = [`${meta.learningRecordCount} 条学习记录`, `${meta.assessmentDimensionCount} 个测评维度`]
  if (meta.masteryCount) parts.push(`${meta.masteryCount} 个掌握度状态`)
  return parts.some((part) => !part.startsWith('0 '))
    ? `基于 ${parts.join(' / ')}`
    : '等待更多学习证据'
})
const profileUpdatedLabel = computed(() => {
  const rawTime = profileSnapshot.value.evidenceMeta.generatedAt || profileSnapshot.value.lastUpdateText
  if (!rawTime) return '暂无画像生成时间'
  const parsedDate = new Date(rawTime)
  return Number.isNaN(parsedDate.getTime()) ? rawTime : parsedDate.toLocaleString('zh-CN', { hour12: false })
})

/**
 * 计算均值百分比。
 *
 * :param values: 百分比列表。
 * :returns: 均值。
 */
function averagePercent(values: number[]): number {
  if (!values.length) return 0
  return Math.round(values.reduce((sum, value) => sum + value, 0) / values.length)
}

/**
 * 收敛画像历史。
 *
 * :param value: 历史列表。
 * :returns: 历史记录。
 */
function normalizeHistoryRecords(value: unknown): HistoryRecord[] {
  return extractList(value, ['items', 'results']).map((rawHistoryItem, index) => {
    const item = asRecord(rawHistoryItem)
    return {
      recordId: String(normalizeIdentifier(item.id, index) ?? index),
      contentText: normalizeText(item.update_reason) || '画像更新',
      timeText: formatDateTime(item.created_at),
      avgMasteryPercent: Math.round(normalizeNumber(item.average_mastery) * 100)
    }
  })
}

/**
 * 加载学生画像。
 *
 * :returns: 无返回值。
 */
async function loadStudentProfile(): Promise<void> {
  loading.value = true
  try {
    if (!currentStudentId.value) {
      appMessage.warning('缺少学生ID参数')
      return
    }

    const payload = asRecord(await getStudentProfileDetail(currentClassId.value, currentStudentId.value, currentCourseId.value))
    if (!Object.keys(payload).length) {
      appMessage.warning('未能获取到学生画像数据')
      return
    }

    studentInfo.userId = String(normalizeIdentifier(payload.user_id) ?? currentStudentId.value)
    studentInfo.displayName = normalizeText(payload.real_name ?? payload.name ?? payload.username) || '学生'
    studentInfo.username = normalizeText(payload.username)
    studentInfo.studentCode = normalizeText(payload.student_id)
    profileSnapshot.value = normalizeProfilePayload(payload)

    const statsPayload = asRecord(payload.answer_stats)
    answerStats.totalCount = normalizeNumber(statsPayload.total)
    answerStats.correctCount = normalizeNumber(statsPayload.correct)
    answerStats.accuracyPercentage = normalizeNumber(statsPayload.accuracy)
    historyRecords.value = normalizeHistoryRecords(payload.profile_history)
  } catch (error) {
    console.error('加载学生画像失败:', error)
    appMessage.error('加载学生画像失败')
  } finally {
    loading.value = false
  }
}

/**
 * 刷新学生画像。
 *
 * :returns: 无返回值。
 */
async function handleRefreshProfile(): Promise<void> {
  if (!currentCourseId.value) {
    appMessage.warning('缺少课程ID，无法刷新画像')
    return
  }
  try {
    await appDialog.confirm('将为该学生重新生成学习画像，可能需要一些时间', '确认刷新', { type: 'info' })
    refreshing.value = true
    await request.post(`/api/teacher/students/${currentStudentId.value}/refresh-profile`, { course_id: currentCourseId.value })
    appMessage.success('画像刷新成功')
    await loadStudentProfile()
  } catch (error) {
    if (error !== 'cancel') {
      console.error('刷新画像失败:', error)
      appMessage.error('刷新画像失败')
    }
  } finally {
    refreshing.value = false
  }
}

/**
 * 返回上一页。
 *
 * :returns: 无返回值。
 */
function goBack(): void {
  void router.back()
}

onMounted(() => {
  void loadStudentProfile()
})
</script>

<style scoped>
.student-profile-view {
  padding: 0;
}

.profile-hero {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 260px;
  gap: 18px;
  margin-top: 20px;
  padding: 18px 20px;
  border: 1px solid rgba(15, 108, 189, 0.12);
  border-radius: 8px;
  background: var(--bg-card);
  box-shadow: var(--shadow-light);
}

.hero-main {
  display: flex;
  align-items: center;
  gap: 16px;
  min-width: 0;
}

.student-avatar {
  flex-shrink: 0;
  background: var(--fl-color-brand-background);
  color: #fff;
  font-size: 24px;
  font-weight: 700;
}

.student-meta {
  min-width: 0;
}

.student-meta h3 {
  margin: 0 0 6px;
  color: var(--fl-color-neutral-foreground-1);
  font-size: 20px;
}

.student-meta p:not(.hero-eyebrow) {
  margin: 0 0 10px;
  color: var(--fl-color-neutral-foreground-2);
  line-height: 1.7;
}

.hero-eyebrow {
  margin: 0 0 4px;
  color: var(--fl-color-brand-foreground);
  font-size: 12px;
  font-weight: 800;
  letter-spacing: 0.16em;
  text-transform: uppercase;
}

.profile-meta-card {
  padding: 14px;
  border: 1px solid rgba(16, 124, 16, 0.12);
  border-radius: 8px;
  background: rgba(16, 124, 16, 0.08);
}

.profile-meta-card span,
.profile-meta-card em {
  display: block;
  color: var(--fl-color-neutral-foreground-2);
  font-size: 12px;
  font-style: normal;
  line-height: 1.6;
}

.profile-meta-card strong {
  display: block;
  margin: 6px 0;
  color: var(--fl-color-neutral-foreground-1);
  font-size: 14px;
  line-height: 1.5;
}

.meta-tags {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.metric-strip {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  margin-top: 16px;
}

.metric-card {
  padding: 14px 16px;
  border: 1px solid rgba(0, 0, 0, 0.05);
  border-radius: 8px;
  background: var(--bg-card);
  box-shadow: var(--shadow-light);
}

.metric-card.warning {
  border-color: rgba(241, 161, 10, 0.24);
}

.metric-card span,
.metric-card em {
  display: block;
  color: var(--fl-color-neutral-foreground-2);
  font-size: 13px;
  font-style: normal;
}

.metric-card strong {
  display: block;
  margin: 6px 0 4px;
  color: var(--fl-color-neutral-foreground-1);
  font-size: 26px;
  line-height: 1.1;
}

.content-row {
  margin-top: 20px;
}

.mastery-list {
  max-height: 240px;
  overflow-y: auto;
  padding: 4px 0;
}

.mastery-item {
  margin-bottom: 14px;
}

.mastery-item:last-child {
  margin-bottom: 0;
}

.mastery-label {
  display: flex;
  justify-content: space-between;
  margin-bottom: 6px;
  font-size: 13px;
  color: var(--fl-color-neutral-foreground-2);
}

.summary-card,
.learning-card {
  margin-top: 20px;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
}

.summary-grid {
  display: grid;
  gap: 12px;
}

.summary-text,
.summary-block {
  margin: 0;
  padding: 14px;
  border-radius: 8px;
  background: var(--bg-soft);
  color: var(--fl-color-neutral-foreground-1);
  line-height: 1.8;
  overflow-wrap: anywhere;
}

.summary-block p {
  margin: 8px 0 0;
  line-height: 1.7;
}

.weakness-block {
  box-shadow: inset 4px 0 0 rgba(241, 161, 10, 0.55);
}

.suggestion-block {
  box-shadow: inset 4px 0 0 rgba(15, 108, 189, 0.42);
}

.timeline-card {
  padding: 8px 12px;
}

.timeline-card p {
  margin: 0 0 8px;
  color: var(--fl-color-neutral-foreground-1);
}

@media (max-width: 1024px) {
  .profile-hero,
  .metric-strip {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 768px) {
  .hero-main {
    align-items: flex-start;
    flex-direction: column;
  }
}
</style>
