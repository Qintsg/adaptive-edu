<template>
  <div class="assessment-report-view">
    <n-page-header class="page-header" @back="goBack">
      <template #content>
        <span>初始评测报告</span>
      </template>
    </n-page-header>

    <div v-if="loading && !report" class="report-loading">
      <n-icon class="is-loading" :size="32">
        <Loading />
      </n-icon>
      <p>正在加载评测报告…</p>
    </div>

    <template v-else-if="report">
      <n-card class="score-card" shadow="hover">
        <div class="score-overview">
          <div class="score-circle" :style="{ borderColor: scoreColor }">
            <span class="score-number">{{ report.score }}</span>
            <span class="score-total">/ {{ report.totalScore }}</span>
          </div>
          <div class="score-info">
            <n-tag :type="gradeTagType" :bordered="false">{{ gradeLabel }}</n-tag>
            <h3>{{ scoreSummary }}</h3>
            <p>答对 <b>{{ report.correctCount }}</b> / {{ report.totalCount }} 题，正确率 <b>{{ accuracy }}%</b></p>
            <p v-if="weakPoints.length">当前优先处理 {{ weakPoints.length }} 个薄弱知识点。</p>
          </div>
        </div>
      </n-card>

      <n-card v-if="radarData.length" class="report-section" shadow="hover">
        <template #header>知识点掌握雷达</template>
        <RadarChart :data="radarData" :max="100" height="300px" />
      </n-card>

      <n-card v-if="masteryItems.length" class="report-section" shadow="hover">
        <template #header>知识点掌握明细</template>
        <n-data-table
          :columns="masteryColumns"
          :data="masteryItems"
          :pagination="{ pageSize: 8 }"
          :row-key="row => row.id"
          size="small"
        />
      </n-card>

      <n-card class="report-section" shadow="hover">
        <template #header>下一步行动</template>
        <div v-if="weakPoints.length" class="action-panel">
          <p>建议优先围绕薄弱点生成学习路径，再按路径完成资源学习与小测。</p>
          <div class="weak-actions">
            <n-button
              v-for="point in weakPoints"
              :key="point.id"
              secondary
              type="warning"
              @click="goToLearningPath(point)"
            >
              {{ point.name }}
            </n-button>
          </div>
          <n-button type="primary" @click="goToLearningPath()">
            针对薄弱点生成学习路径
          </n-button>
        </div>
        <n-empty v-else description="当前没有明显薄弱知识点">
          <template #extra>
            <n-button type="primary" @click="goToLearningPath()">继续学习路径</n-button>
          </template>
        </n-empty>
      </n-card>

      <n-card class="report-section" shadow="hover">
        <template #header>
          <div class="card-header">
            <span>
              <n-icon><MagicStick /></n-icon>
              AI 学习建议
            </span>
            <n-tag v-if="generating" type="warning" size="small" :bordered="false">
              <n-icon class="is-loading"><Loading /></n-icon>
              生成中…
            </n-tag>
          </div>
        </template>

        <div v-if="generating" class="generating-hint">
          <n-icon class="is-loading" :size="24">
            <Loading />
          </n-icon>
          <div class="generating-text">
            <p class="generating-title">{{ aiProgress.stageText.value }}</p>
            <p class="generating-desc">AI 正在分析答题数据、掌握度快照与课程路径，请稍候。</p>
            <n-progress :percentage="aiProgress.progress.value" :show-text="true" :stroke-width="6" />
          </div>
        </div>

        <div v-else-if="generationError" class="generation-error">
          <n-alert title="部分内容生成失败" type="warning" :description="generationError" show-icon :closable="false" />
          <n-button type="primary" size="small" @click="retryPoll">重试</n-button>
        </div>

        <template v-else-if="feedback">
          <div v-if="feedback.analysis" class="feedback-section">
            <h4>综合分析</h4>
            <p>{{ feedback.analysis }}</p>
          </div>
          <div v-if="feedback.knowledgeGaps.length" class="feedback-section">
            <h4>薄弱知识点</h4>
            <n-tag v-for="gap in feedback.knowledgeGaps" :key="gap" type="error" :bordered="false" class="feedback-tag">
              {{ gap }}
            </n-tag>
          </div>
          <div v-if="feedback.recommendations.length" class="feedback-section">
            <h4>改进建议</h4>
            <ul>
              <li v-for="rec in feedback.recommendations" :key="rec">{{ rec }}</li>
            </ul>
          </div>
          <div v-if="feedback.nextTasks.length" class="feedback-section">
            <h4>下一步学习任务</h4>
            <ul>
              <li v-for="task in feedback.nextTasks" :key="task">{{ task }}</li>
            </ul>
          </div>
          <div v-if="feedback.encouragementText" class="encouragement">
            {{ feedback.encouragementText }}
          </div>
        </template>

        <p v-else class="muted-text">暂无 AI 学习建议</p>
      </n-card>

      <n-card v-if="questionDetails.length" class="report-section" shadow="hover">
        <template #header>答题详情</template>
        <n-collapse>
          <n-collapse-item v-for="(question, index) in questionDetails" :key="question.id" :name="index">
            <template #title>
              <span>第 {{ index + 1 }} 题</span>
              <n-tag :type="question.isCorrect ? 'success' : 'error'" size="small" class="detail-status">
                {{ question.isCorrect ? '正确' : '错误' }}
              </n-tag>
            </template>
            <p class="question-content">{{ question.content }}</p>
            <div v-if="question.options.length" class="option-review">
              <div
                v-for="(option, optionIndex) in question.options"
                :key="`${question.id}-${optionIndex}`"
                class="option-row"
                :class="{ correct: option.isCorrect, selected: option.isSelected }"
              >
                <span class="option-prefix">{{ option.prefix }}</span>
                <span class="option-text">{{ option.label }}</span>
                <n-tag v-if="option.isCorrect" size="small" type="success" :bordered="false">正确选项</n-tag>
                <n-tag v-if="option.isSelected" size="small" :type="question.isCorrect ? 'success' : 'warning'" :bordered="false">
                  你的选择
                </n-tag>
              </div>
            </div>
            <p>
              <span class="label">你的答案：</span>
              <span :class="question.isCorrect ? 'correct-answer' : 'wrong-answer'">
                {{ question.studentAnswerDisplay || formatAnswer(question.studentAnswer) }}
              </span>
            </p>
            <p>
              <span class="label">正确答案：</span>
              <span class="correct-answer">{{ question.correctAnswerDisplay || formatAnswer(question.correctAnswer) }}</span>
            </p>
            <p v-if="question.analysis" class="analysis">
              <span class="label">解析：</span>{{ question.analysis }}
            </p>
          </n-collapse-item>
        </n-collapse>
      </n-card>
    </template>

    <n-empty v-else description="暂无评测数据" />
  </div>
</template>

<script setup>
/**
 * 初始测评报告视图。
 *
 * :Project: adaptive-edu
 * :File: AssessmentReportView.vue
 * :Author: Qintsg
 * :Date: 2026-06-13
 */
import { computed, h, onMounted, onUnmounted, ref } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import {
  NAlert,
  NButton,
  NCard,
  NCollapse,
  NCollapseItem,
  NDataTable,
  NEmpty,
  NIcon,
  NPageHeader,
  NProgress,
  NTag
} from 'naive-ui'
import {
  Sparkle24Regular as Loading,
  Wand24Regular as MagicStick
} from '@vicons/fluent'

import RadarChart from '@/components/charts/RadarChart.vue'
import { useCourseStore } from '@/stores/course'
import { appMessage } from '@/utils/feedback'
import { getKnowledgeResult } from '@/api/student/assessment'
import { useAIProgress } from '@/composables/useAIProgress'
import { normalizeAssessmentReportData } from './assessment/assessmentReportModels'

const router = useRouter()
const route = useRoute()
const courseStore = useCourseStore()

const loading = ref(true)
const reportData = ref(null)
const generating = ref(false)
const generationError = ref(null)
const pollTimer = ref(null)
const POLL_INTERVAL = 1500

const aiProgress = useAIProgress({
  maxDuration: 180_000,
  stages: [
    { at: 0, text: '正在为你生成个性化学习建议…' },
    { at: 10, text: '正在分析你的答题数据…' },
    { at: 25, text: '知识追踪模型评估中…' },
    { at: 40, text: '正在检测薄弱知识点…' },
    { at: 55, text: '生成学习反馈报告中…' },
    { at: 70, text: '规划后续学习路径…' },
    { at: 85, text: '即将完成，请稍候…' },
  ],
})

const report = computed(() => normalizeAssessmentReportData(reportData.value))
const feedback = computed(() => report.value?.feedback || null)
const masteryItems = computed(() => report.value?.mastery || [])
const questionDetails = computed(() => report.value?.questionDetails || [])
const accuracy = computed(() => {
  if (!report.value) return 0
  return report.value.totalCount > 0
    ? Math.round((report.value.correctCount / report.value.totalCount) * 100)
    : 0
})
const scoreColor = computed(() => {
  if (accuracy.value >= 80) return 'var(--color-success)'
  if (accuracy.value >= 60) return 'var(--color-warning)'
  return 'var(--color-error)'
})
const gradeLabel = computed(() => {
  if (accuracy.value >= 85) return '掌握优秀'
  if (accuracy.value >= 70) return '整体稳定'
  if (accuracy.value >= 60) return '需要巩固'
  return '重点补强'
})
const gradeTagType = computed(() => {
  if (accuracy.value >= 80) return 'success'
  if (accuracy.value >= 60) return 'warning'
  return 'error'
})
const scoreSummary = computed(() => {
  if (accuracy.value >= 85) return '当前知识基础较稳，可以进入下一阶段学习。'
  if (accuracy.value >= 70) return '整体表现不错，建议补齐少量薄弱点。'
  if (accuracy.value >= 60) return '已有基础，但需要按薄弱点集中复习。'
  return '建议先处理关键薄弱点，再继续推进新内容。'
})
const weakPoints = computed(() => {
  const weakByMastery = masteryItems.value.filter(item => item.masteryRate < 0.6)
  if (weakByMastery.length) return weakByMastery
  return (feedback.value?.knowledgeGaps || []).map((name, index) => ({
    id: `gap_${index}`,
    pointId: '',
    name,
    masteryRate: 0,
    masteryPercent: 0,
    level: '薄弱',
    isWeak: true
  }))
})
const radarData = computed(() =>
  masteryItems.value.slice(0, 8).map(item => ({
    name: item.name,
    value: item.masteryPercent,
    max: 100
  }))
)

const masteryColumns = computed(() => [
  {
    title: '知识点',
    key: 'name',
    minWidth: 160
  },
  {
    title: '掌握度',
    key: 'masteryPercent',
    sorter: (left, right) => left.masteryPercent - right.masteryPercent,
    render: (row) => h('div', { class: 'mastery-cell' }, [
      h(NProgress, {
        percentage: row.masteryPercent,
        strokeWidth: 14,
        color: masteryColor(row.masteryRate),
        railColor: 'var(--fill-secondary)',
        showIndicator: false
      }),
      h('span', { class: 'mastery-value' }, `${row.masteryPercent}%`)
    ])
  },
  {
    title: '状态',
    key: 'level',
    sorter: (left, right) => left.masteryPercent - right.masteryPercent,
    render: (row) => h(NTag, {
      type: row.isWeak ? 'error' : row.masteryRate >= 0.8 ? 'success' : 'warning',
      bordered: false
    }, { default: () => row.level })
  },
  {
    title: '行动',
    key: 'actions',
    width: 120,
    render: (row) => h(NButton, {
      size: 'small',
      secondary: true,
      type: row.isWeak ? 'warning' : 'primary',
      onClick: () => goToLearningPath(row)
    }, { default: () => row.isWeak ? '补弱点' : '去学习' })
  }
])

/**
 * 格式化答案展示。
 *
 * :param ans: 原始答案。
 * :returns: 可读答案。
 */
const formatAnswer = (ans) => {
  if (ans === null || ans === undefined) return '未作答'
  if (typeof ans === 'boolean') return ans ? '正确' : '错误'
  if (Array.isArray(ans)) return ans.join(', ')
  return String(ans)
}

const masteryColor = (rate) => {
  if (rate >= 0.8) return 'var(--color-success)'
  if (rate >= 0.6) return 'var(--color-warning)'
  return 'var(--color-error)'
}

const goBack = () => router.push('/student/assessment')

/**
 * 携带薄弱点跳转学习路径。
 *
 * :param point: 单个知识点；为空时使用所有薄弱点。
 * :returns: 无返回值。
 */
const goToLearningPath = (point = null) => {
  const selectedPoints = point ? [point] : weakPoints.value
  const weakPointQuery = selectedPoints
    .map(item => item.pointId || item.name)
    .filter(Boolean)
    .join(',')
  router.push({
    path: '/student/learning-path',
    query: {
      course_id: route.query['course_id'] || courseStore.courseId,
      weak_points: weakPointQuery,
      source: 'assessment_report'
    }
  })
}

const startPolling = (courseId) => {
  aiProgress.start()

  const doPoll = async () => {
    if (!aiProgress.isRunning.value && aiProgress.progress.value >= 95) {
      stopPolling()
      generating.value = false
      generationError.value = '生成超时，请稍后在此页面刷新查看'
      return
    }

    try {
      const result = await getKnowledgeResult(courseId)
      if (result) {
        reportData.value = { ...reportData.value, ...result }
        generating.value = Boolean(result?.['generating'])

        if (!result?.['generating']) {
          stopPolling()
          aiProgress.complete()
          generationError.value = result?.['generation_error'] || null
          if (!result?.['generation_error']) {
            appMessage.success('学习建议已生成')
          }
        }
      }
    } catch (error) {
      const status = error?.response?.status || error?.status
      if (status === 404) {
        stopPolling()
        generating.value = false
        reportData.value = null
        return
      }
      console.warn('轮询失败:', error)
    }
  }

  pollTimer.value = setInterval(doPoll, POLL_INTERVAL)
  doPoll()
}

const stopPolling = () => {
  if (pollTimer.value) {
    clearInterval(pollTimer.value)
    pollTimer.value = null
  }
}

const retryPoll = () => {
  const courseId = route.query['course_id'] || courseStore.courseId
  if (!courseId) return
  generationError.value = null
  generating.value = true
  startPolling(courseId)
}

onMounted(() => {
  const courseId = route.query['course_id'] || courseStore.courseId

  try {
    const cached = sessionStorage.getItem('assessment_report_data')
    if (cached) {
      const data = JSON.parse(cached)
      reportData.value = data
      generating.value = Boolean(data?.['generating'])
      sessionStorage.removeItem('assessment_report_data')

      if (data?.['generating'] && courseId) {
        startPolling(courseId)
      }
    } else if (courseId) {
      generating.value = true
      startPolling(courseId)
    } else {
      appMessage.info('评测数据可能已过期，请重新进行测评')
    }
  } catch {
    appMessage.error('无法加载评测报告')
  } finally {
    loading.value = false
  }
})

onUnmounted(() => {
  stopPolling()
})
</script>

<style scoped src="./AssessmentReportView.css"></style>
