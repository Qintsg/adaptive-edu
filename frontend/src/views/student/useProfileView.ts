/**
 * 学生画像页面状态编排。
 *
 * :Project: adaptive-edu
 * :File: useProfileView.ts
 * :Author: Qintsg
 * :Date: 2026-06-15
 */

import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import type { EChartsCoreOption as EChartsOption } from 'echarts/core'
import { useRouter } from 'vue-router'
import { appMessage } from '@/utils/feedback'
import { getAIProfileAnalysis } from '@/api/student/ai'
import { getProfile, refreshProfileWithAI } from '@/api/student/profile'
import { useAIProgress } from '@/composables/useAIProgress'
import { useEChart } from '@/composables/useEChart'
import { useAssessmentStore } from '@/stores/assessment'
import { useCourseStore } from '@/stores/course'
import { useUserStore } from '@/stores/user'
import type { FluentThemeMode } from '@/theme/fluent-tokens'
import { getFluentEChartColors, getFluentProgressColor } from '@/theme/echarts'
import {
  buildDefaultProfileSnapshot,
  normalizeAssessmentReadyState,
  normalizeNumber,
  normalizeProfilePayload,
  normalizeProfileSuggestionList,
  normalizeText,
  wrapAxisLabel,
  type ProfileSnapshotModel
} from './profileModels'

const getErrorStatus = (error: unknown): number | undefined => {
  if (!error || typeof error !== 'object') return undefined
  const payload = error as { response?: { status?: unknown }; status?: unknown }
  const status = Number(payload.response?.status ?? payload.status)
  return Number.isFinite(status) ? status : undefined
}

export function useProfileView() {
  const router = useRouter()
  const userStore = useUserStore()
  const courseStore = useCourseStore()
  const assessmentStore = useAssessmentStore()
  const loading = ref(true)
  const aiLoading = ref(false)
  const refreshing = ref(false)
  const aiLoadFailed = ref(false)
  const profileSnapshot = ref<ProfileSnapshotModel>(buildDefaultProfileSnapshot())
  const aiSuggestions = ref<string[]>([])
  const assessmentReady = ref(false)
  const masteryChartRef = ref<HTMLElement | null>(null)
  const isMounted = ref(false)

  const aiProgress = useAIProgress({
    stages: [
      { at: 0, text: '正在准备分析...' },
      { at: 15, text: '正在读取学习记录...' },
      { at: 30, text: '正在评估能力画像...' },
      { at: 50, text: '正在生成个性化建议...' },
      { at: 75, text: '正在整合分析结果...' },
      { at: 90, text: '即将完成...' }
    ],
    tickInterval: 600
  })

  const username = computed(() => userStore.username || '同学')
  const learnerTags = computed(() => profileSnapshot.value.learnerTagList)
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
  const profileStrength = computed(() => profileSnapshot.value.strengthText)
  const profileSuggestion = computed(() => profileSnapshot.value.suggestionText)
  const profileEvidenceLabel = computed(() => {
    const meta = profileSnapshot.value.evidenceMeta
    const learningRecordCount = meta.learningRecordCount
    const assessmentDimensionCount = meta.assessmentDimensionCount
    const masteryCount = meta.masteryCount || masteryData.value.length
    if (!learningRecordCount && !assessmentDimensionCount && !masteryCount) return '等待更多学习证据'
    const evidenceParts = [`${learningRecordCount} 条学习记录`, `${assessmentDimensionCount} 个测评维度`]
    if (masteryCount) evidenceParts.push(`${masteryCount} 个掌握度状态`)
    return `基于 ${evidenceParts.join(' / ')}`
  })
  const profileUpdatedLabel = computed(() => {
    const rawTime = profileSnapshot.value.evidenceMeta.generatedAt || profileSnapshot.value.lastUpdateText
    if (!rawTime) return '暂无画像生成时间'
    const parsedDate = new Date(rawTime)
    if (Number.isNaN(parsedDate.getTime())) return rawTime
    return parsedDate.toLocaleString('zh-CN', { hour12: false })
  })
  const aiProgressPercent = computed(() => normalizeNumber(aiProgress.progress.value))
  const aiProgressStageText = computed(() => normalizeText(aiProgress.stageText.value) || '正在准备分析...')
  const noAssessmentDone = computed(() => !abilityData.value.length && !masteryData.value.length && !profileSummary.value)
  const highMasteryCount = computed(() => masteryData.value.filter((item) => item.value >= 80).length)
  const mediumMasteryCount = computed(() => masteryData.value.filter((item) => item.value >= 60 && item.value < 80).length)
  const lowMasteryCount = computed(() => masteryData.value.filter((item) => item.value < 60).length)

  const abilityAverage = computed(() => {
    if (!abilityData.value.length) return 0
    const totalScore = abilityData.value.reduce((sum, item) => sum + item.value, 0)
    return Math.round(totalScore / abilityData.value.length)
  })

  const masteryAverage = computed(() => {
    if (!masteryData.value.length) return 0
    const totalScore = masteryData.value.reduce((sum, item) => sum + item.value, 0)
    return Math.round(totalScore / masteryData.value.length)
  })

  const strongestAbility = computed(() => [...abilityData.value].sort((left, right) => right.value - left.value)[0] || null)
  const weakestAbility = computed(() => [...abilityData.value].sort((left, right) => left.value - right.value)[0] || null)
  const topWeakMasteries = computed(() => [...masteryData.value].sort((left, right) => left.value - right.value).slice(0, 3))
  const learningFocusLabel = computed(() => {
    if (!masteryData.value.length) return '暂无知识追踪数据'
    if (lowMasteryCount.value) return `${lowMasteryCount.value} 个薄弱项待突破`
    if (mediumMasteryCount.value) return `${mediumMasteryCount.value} 个知识点待巩固`
    return '整体掌握稳定'
  })
  const profileCompleteness = computed(() => {
    const abilityScore = abilityData.value.length ? 34 : 0
    const masteryScore = masteryData.value.length ? 42 : 0
    const narrativeScore = profileSummary.value || profileStrength.value || profileWeakness.value ? 24 : 0
    return abilityScore + masteryScore + narrativeScore
  })
  const masteryChartHeight = computed(() => Math.max(220, masteryData.value.length * 34 + 20))
  const masteryViewportHeight = computed(() => Math.min(Math.max(220, masteryData.value.length * 24), 420))

  const resetProfileState = () => {
    profileSnapshot.value = buildDefaultProfileSnapshot()
    aiSuggestions.value = []
    aiLoadFailed.value = false
    assessmentReady.value = false
  }

  const buildMasteryChartOption = (mode: FluentThemeMode): EChartsOption | null => {
    if (!masteryData.value.length) return null

    const items = [...masteryData.value].sort((a, b) => a.value - b.value)
    const colors = getFluentEChartColors(mode, masteryChartRef.value)

    return {
      backgroundColor: 'transparent',
      animationDuration: 400,
      tooltip: {
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        backgroundColor: colors.tooltipBackground,
        borderColor: colors.tooltipBorder,
        textStyle: { color: colors.textPrimary },
        formatter: (params) => {
          const item = params[0]
          return `${item.name}<br/>掌握度：<b>${item.value}%</b>`
        }
      },
      grid: { left: 32, right: 32, top: 12, bottom: 12, containLabel: true },
      xAxis: {
        type: 'value',
        max: 100,
        axisLabel: { formatter: '{value}%', color: colors.textSecondary },
        splitLine: { lineStyle: { color: colors.splitLine } }
      },
      yAxis: {
        type: 'category',
        data: items.map((item) => item.name),
        axisTick: { show: false },
        axisLine: { show: false },
        axisLabel: {
          color: colors.textPrimary,
          width: 220,
          lineHeight: 18,
          fontSize: 12,
          formatter: (axisLabelText) => wrapAxisLabel(axisLabelText)
        }
      },
      series: [
        {
          type: 'bar',
          barWidth: 16,
          data: items.map((item) => ({
            value: item.value,
            itemStyle: {
              color: getFluentProgressColor(item.value, mode, masteryChartRef.value),
              borderRadius: [0, 10, 10, 0]
            }
          })),
          label: {
            show: true,
            position: 'right',
            formatter: '{c}%',
            color: colors.textSecondary,
            fontSize: 12
          }
        }
      ]
    } as EChartsOption
  }

  const {
    refresh: refreshMasteryChart,
    resize: resizeMasteryChart,
    dispose: disposeMasteryChart
  } = useEChart(masteryChartRef, buildMasteryChartOption)

  const loadProfileData = async () => {
    loading.value = true
    try {
      if (!courseStore.courseId) {
        resetProfileState()
        disposeMasteryChart()
        appMessage.warning('请先选择课程')
        return
      }

      const rawProfilePayload = await getProfile(courseStore.courseId)
      if (!rawProfilePayload) {
        resetProfileState()
        disposeMasteryChart()
        return
      }

      profileSnapshot.value = normalizeProfilePayload(rawProfilePayload)
    } catch (error) {
      console.error('获取画像数据失败:', error)
      const status = getErrorStatus(error)
      if (status && status !== 404) appMessage.error('获取画像数据失败，请稍后重试')
    } finally {
      loading.value = false
      if (masteryData.value.length) {
        await nextTick()
        refreshMasteryChart()
        resizeMasteryChart()
      } else {
        disposeMasteryChart()
      }
    }
  }

  const loadAISuggestions = async () => {
    try {
      if (!courseStore.courseId) {
        aiSuggestions.value = []
        aiLoadFailed.value = false
        assessmentReady.value = false
        return
      }

      const assessmentStatusPayload = await assessmentStore.fetchStatus(courseStore.courseId)
      assessmentReady.value = normalizeAssessmentReadyState(assessmentStatusPayload, courseStore.courseId).ready

      if (!assessmentReady.value) {
        aiSuggestions.value = []
        aiLoadFailed.value = false
        return
      }

      aiLoading.value = true
      aiLoadFailed.value = false
      aiProgress.start()
      aiSuggestions.value = normalizeProfileSuggestionList(await getAIProfileAnalysis(courseStore.courseId))
    } catch (error) {
      aiLoadFailed.value = true
      aiSuggestions.value = []
      console.error('获取 AI 建议失败:', error)
    } finally {
      aiProgress.complete()
      aiLoading.value = false
    }
  }

  const refreshAISuggestions = async () => {
    if (!courseStore.courseId) {
      appMessage.warning('请先选择课程')
      return
    }

    aiLoading.value = true
    aiProgress.start()
    try {
      aiSuggestions.value = normalizeProfileSuggestionList(await getAIProfileAnalysis(courseStore.courseId, true))
      aiLoadFailed.value = false
      appMessage.success('AI 建议已刷新')
    } catch (error) {
      console.error('刷新 AI 建议失败:', error)
      appMessage.error('刷新 AI 建议失败，请稍后重试')
    } finally {
      aiProgress.complete()
      aiLoading.value = false
    }
  }

  const refreshProfile = async () => {
    if (!courseStore.courseId) {
      appMessage.warning('请先选择课程')
      return
    }

    refreshing.value = true
    appMessage.info('画像刷新已开始，可以继续浏览其他页面')
    try {
      await refreshProfileWithAI(courseStore.courseId)
      if (isMounted.value) {
        await loadProfileData()
        void refreshAISuggestions()
      }
      appMessage.success('学习画像刷新完成')
    } catch (error) {
      console.error('刷新画像失败:', error)
      appMessage.error('刷新画像失败，请稍后重试')
    } finally {
      if (isMounted.value) refreshing.value = false
    }
  }

  const goToWeakPoint = (pointId: string): void => {
    if (!pointId) {
      void router.push('/student/knowledge-map')
      return
    }
    void router.push({
      path: '/student/knowledge-map',
      query: { point_id: pointId, source: 'profile' }
    })
  }

  const goToLearningPathForPoint = (pointId: string): void => {
    void router.push({
      path: '/student/learning-path',
      query: pointId
        ? { focus_point_id: pointId, point_id: pointId, source: 'profile' }
        : { source: 'profile' }
    })
  }

  watch(() => courseStore.courseId, (newValue, oldValue) => {
    if (newValue && newValue !== oldValue) {
      void loadProfileData()
      void loadAISuggestions()
    }

    if (!newValue) {
      resetProfileState()
      disposeMasteryChart()
    }
  })

  onMounted(() => {
    isMounted.value = true
    void loadProfileData()
    void loadAISuggestions()
  })

  onUnmounted(() => {
    isMounted.value = false
    aiProgress.reset()
    disposeMasteryChart()
  })

  return {
    abilityAverage,
    abilityData,
    aiLoadFailed,
    aiLoading,
    aiProgressPercent,
    aiProgressStageText,
    aiSuggestions,
    assessmentReady,
    highMasteryCount,
    learnerTags,
    learningFocusLabel,
    goToLearningPathForPoint,
    goToWeakPoint,
    loadAISuggestions,
    loading,
    lowMasteryCount,
    masteryAverage,
    masteryChartHeight,
    masteryChartRef,
    masteryData,
    masteryViewportHeight,
    mediumMasteryCount,
    noAssessmentDone,
    profileCompleteness,
    profileStrength,
    profileSummary,
    profileEvidenceLabel,
    profileSuggestion,
    profileUpdatedLabel,
    profileWeakness,
    refreshAISuggestions,
    refreshing,
    refreshProfile,
    strongestAbility,
    topWeakMasteries,
    username,
    weakestAbility
  }
}
