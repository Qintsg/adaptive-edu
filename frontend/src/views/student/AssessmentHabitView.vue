<template>
  <div class="assessment-habit-view assessment-layout">
    <div class="question-area">
      <n-spin :show="loading">
        <n-card class="question-card" shadow="hover">
          <template #header>
            <div class="card-header">
              <span>学习习惯问卷</span>
              <n-tag type="primary">{{ currentIndex + 1 }} / {{ questions.length || 1 }}</n-tag>
            </div>
          </template>

          <n-steps v-if="stepGroups.length > 1" :current="currentStepIndex + 1" size="small" class="habit-steps">
            <n-step v-for="group in stepGroups" :key="group.index" :title="group.title" />
          </n-steps>

          <div v-if="questions.length > 0" class="progress-summary">
            <span>已答 {{ answeredCount }} / {{ questions.length }}</span>
            <n-progress :percentage="progressPercent" :stroke-width="8" />
          </div>

          <div v-if="questions.length > 0" class="question-content">
            <div class="question-meta">
              <n-tag size="small" type="info">{{ currentStepTitle }}</n-tag>
              <n-tag v-if="isCurrentMarked" size="small" type="warning">已标记</n-tag>
            </div>
            <h3 class="question-title">
              {{ currentQuestion?.text || currentQuestion?.title || currentQuestion?.content }}
            </h3>
            <n-radio-group v-model:value="currentAnswer" class="options-group">
              <n-radio v-for="option in currentQuestion?.options" :key="option.id" :value="option.id" class="option-item">
                {{ option.label }}
              </n-radio>
            </n-radio-group>
          </div>

          <div v-else class="empty-state">
            <n-empty description="暂无题目" />
          </div>

          <div class="question-footer">
            <div class="footer-actions">
              <n-button :disabled="currentIndex === 0" @click="prevQuestion">
                上一题
              </n-button>
              <n-button secondary type="warning" @click="toggleCurrentMark">
                {{ isCurrentMarked ? '取消标记' : '标记待查' }}
              </n-button>
            </div>
            <n-button type="primary" :loading="submitting" :disabled="questions.length === 0" @click="nextQuestion">
              {{ isLastQuestion ? '提交' : '下一题' }}
            </n-button>
          </div>
        </n-card>
      </n-spin>
    </div>

    <AssessmentAnswerNavigator
      v-if="questions.length > 0"
      :items="navigationItems"
      :total="questions.length"
      :answered-count="answeredCount"
      :current-index="currentIndex"
      @go="goToQuestion"
    />

    <AssessmentSubmitConfirm
      :show="showSubmitConfirm"
      title="提交习惯问卷"
      :answered-count="answeredCount"
      :total="questions.length"
      :unanswered-indices="unansweredIndices"
      :loading="submitting"
      hint="提交后系统会更新学习偏好，帮助后续推荐更贴合你的节奏。"
      @cancel="showSubmitConfirm = false"
      @close="showSubmitConfirm = false"
      @confirm="submitAnswers"
      @go="handleSubmitConfirmGo"
    />
  </div>
</template>

<script setup>
/**
 * 习惯问卷视图。
 *
 * :Project: adaptive-edu
 * :File: AssessmentHabitView.vue
 * :Author: Qintsg
 * :Date: 2026-06-13
 */
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { NButton, NCard, NEmpty, NProgress, NRadio, NRadioGroup, NSpin, NStep, NSteps, NTag } from 'naive-ui'

import { getHabitSurvey, submitHabitSurvey, getAssessmentStatus } from '@/api/student/assessment'
import { useCourseStore } from '@/stores/course'
import { useUserStore } from '@/stores/user'
import { appDialog, appMessage } from '@/utils/feedback'
import AssessmentAnswerNavigator from './assessment/AssessmentAnswerNavigator.vue'
import AssessmentSubmitConfirm from './assessment/AssessmentSubmitConfirm.vue'
import { useAssessmentSession } from './assessment/useAssessmentSession'

const router = useRouter()
const courseStore = useCourseStore()
const userStore = useUserStore()

const loading = ref(false)
const submitting = ref(false)
const showSubmitConfirm = ref(false)
const assessmentId = ref(null)
const questions = ref([])
const currentCourseId = computed(() => courseStore.courseId)

const normalizeHabitOption = (option) => ({
  id: option?.value ?? option?.['option_id'] ?? '',
  label: option?.label ?? option?.content ?? '未命名选项'
})

const normalizeHabitQuestion = (question) => ({
  id: question?.['question_id'] ?? question?.id ?? null,
  text: question?.text ?? question?.title ?? question?.content ?? '未命名题目',
  title: question?.title ?? question?.text ?? question?.content ?? '未命名题目',
  content: question?.content ?? question?.title ?? question?.text ?? '未命名题目',
  options: Array.isArray(question?.options) ? question.options.map(normalizeHabitOption) : []
})

const session = useAssessmentSession({
  scope: 'habit',
  userId: computed(() => userStore.userId),
  courseId: currentCourseId,
  assessmentId,
  questions,
  defaultAnswerForQuestion: () => '',
  isAnswerFilled: (answer) => String(answer ?? '').trim().length > 0
})

const {
  answers,
  answeredCount,
  currentAnswer,
  currentIndex,
  currentQuestion,
  goToQuestion,
  initializeAnswers,
  isLastQuestion,
  markSubmitted,
  navigationItems,
  nextQuestion: goNextQuestion,
  prevQuestion,
  progressPercent,
  promptRestoreDraft,
  saveCurrentAnswer,
  toggleCurrentMark,
  unansweredIndices
} = session

const currentStepIndex = computed(() => Math.floor(currentIndex.value / 5))
const stepGroups = computed(() => {
  const groupSize = 5
  const groupCount = Math.ceil(questions.value.length / groupSize)
  return Array.from({ length: groupCount }, (_, index) => ({
    index,
    title: `第 ${index + 1} 组`
  }))
})
const currentStepTitle = computed(() => stepGroups.value[currentStepIndex.value]?.title || '问卷')
const isCurrentMarked = computed(() =>
  navigationItems.value.some(item => item.index === currentIndex.value && item.marked)
)

/**
 * 加载习惯问卷题目。
 *
 * :returns: 无返回值。
 */
const loadQuestions = async () => {
  loading.value = true
  try {
    const courseId = currentCourseId.value
    if (!courseId) {
      appMessage.warning('请先选择课程')
      await router.push('/student/course-select')
      return
    }

    try {
      const status = await getAssessmentStatus(courseId)
      if (status?.['habit_done'] || status?.['habit_completed']) {
        await appDialog.confirm(
          '您已经完成过习惯问卷。重新填写将覆盖之前的结果，是否继续？',
          '提示',
          { confirmButtonText: '重新填写', cancelButtonText: '返回', type: 'warning' }
        )
      }
    } catch (error) {
      if (error === 'cancel') {
        await router.push('/student/assessment')
        return
      }
    }

    const result = await getHabitSurvey(courseId)
    const rawQuestions = Array.isArray(result)
      ? result
      : Array.isArray(result?.['questions'])
        ? result['questions']
        : []
    assessmentId.value = result?.['survey_id'] ?? `habit_${courseId}`
    questions.value = rawQuestions.map(normalizeHabitQuestion)
    initializeAnswers()
    await promptRestoreDraft()
  } catch (error) {
    console.error('获取习惯问卷题目失败:', error)
    appMessage.error('获取题目失败，请刷新重试')
  } finally {
    loading.value = false
  }
}

/**
 * 下一题或打开提交确认。
 *
 * :returns: 无返回值。
 */
const nextQuestion = () => {
  saveCurrentAnswer()
  if (isLastQuestion.value) {
    showSubmitConfirm.value = true
    return
  }
  goNextQuestion()
}

/**
 * 从提交确认弹窗跳转题目。
 *
 * :param index: 题目序号。
 * :returns: 无返回值。
 */
const handleSubmitConfirmGo = (index) => {
  showSubmitConfirm.value = false
  goToQuestion(index)
}

/**
 * 提交答案。
 *
 * :returns: 无返回值。
 */
const submitAnswers = async () => {
  if (submitting.value) return
  saveCurrentAnswer()
  submitting.value = true
  try {
    const submissionData = {
      course_id: currentCourseId.value,
      responses: questions.value.map((question, index) => ({
        question_id: question.id,
        answer: answers.value[index] || ''
      }))
    }
    await submitHabitSurvey(submissionData)
    markSubmitted()
    showSubmitConfirm.value = false
    appMessage.success('习惯问卷完成！')
    await router.push('/student/assessment')
  } catch (error) {
    console.error('提交习惯问卷失败:', error)
    appMessage.error('提交失败，请重试')
  } finally {
    submitting.value = false
  }
}

onMounted(() => {
  loadQuestions()
})
</script>

<style scoped>
.assessment-habit-view {
  max-width: 1100px;
  margin: 0 auto;
}

.assessment-layout {
  display: flex;
  align-items: flex-start;
  gap: 20px;
}

.question-area {
  flex: 1;
  min-width: 0;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.habit-steps {
  margin-bottom: 18px;
}

.progress-summary {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: center;
  gap: 14px;
  color: var(--text-secondary);
  font-size: 13px;
}

.question-content {
  padding: 20px 0;
}

.question-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}

.question-title {
  font-size: 18px;
  color: var(--text-primary);
  margin: 0 0 24px;
  line-height: 1.6;
}

.options-group {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.option-item {
  padding: 16px 20px;
  border: 1px solid var(--border-secondary);
  border-radius: 8px;
  transition: all 0.3s;
  margin: 0;
}

.option-item:hover {
  border-color: var(--color-primary);
  background: var(--color-primary-bg);
}

.question-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  padding-top: 20px;
  border-top: 1px solid var(--border-secondary);
}

.footer-actions {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
}

@media (max-width: 767px) {
  .assessment-layout {
    flex-direction: column;
  }

  .progress-summary {
    grid-template-columns: 1fr;
  }

  .question-footer {
    flex-direction: column;
    align-items: stretch;
  }
}
</style>
