<template>
  <div class="assessment-knowledge-view">
    <div class="assessment-layout">
      <div class="question-area">
        <n-spin :show="loading">
          <n-card class="question-card" shadow="hover">
            <template #header>
              <div class="card-header">
                <div class="card-title">
                  <span>知识测评</span>
                  <n-tag size="small" type="info">{{ questions.length }} 题</n-tag>
                  <n-tag v-if="totalScore > 0" size="small" type="warning">总分 {{ totalScore }}</n-tag>
                </div>
                <n-tag type="primary">{{ currentIndex + 1 }} / {{ questions.length || 1 }}</n-tag>
              </div>
            </template>

            <div v-if="questions.length > 0" class="progress-summary">
              <span>已答 {{ answeredCount }} / {{ questions.length }}</span>
              <n-progress :percentage="progressPercent" :stroke-width="8" />
            </div>

            <div v-if="questions.length > 0" class="question-content">
              <div class="question-meta">
                <n-tag size="small" type="success">{{ typeLabelMap[currentQuestionType] || '未知题型' }}</n-tag>
                <n-tag v-if="currentQuestion?.score" size="small" type="warning">{{ currentQuestion.score }} 分</n-tag>
                <n-tag v-if="currentQuestion?.difficulty" size="small">
                  难度：{{ difficultyLabel(currentQuestion.difficulty) }}
                </n-tag>
                <n-tag v-if="isCurrentMarked" size="small" type="warning">已标记</n-tag>
              </div>
              <h3 class="question-title" v-html="displayTitle"></h3>

              <template v-if="['single_choice', 'true_false'].includes(currentQuestionType)">
                <n-radio-group v-model:value="currentAnswer" :key="currentQuestion?.id" class="options-group">
                  <n-radio
                    v-for="option in currentQuestion?.options"
                    :key="`${currentQuestion?.id}-${option.id}`"
                    :value="option.id"
                    class="option-item"
                  >
                    <span v-if="option.letter" class="option-letter">{{ option.letter }}.</span>
                    <span>{{ option.label }}</span>
                  </n-radio>
                </n-radio-group>
              </template>

              <template v-else-if="currentQuestionType === 'multiple_choice'">
                <n-checkbox-group v-model:value="currentAnswer" :key="currentQuestion?.id" class="options-group">
                  <n-checkbox
                    v-for="option in currentQuestion?.options"
                    :key="`${currentQuestion?.id}-${option.id}`"
                    :value="option.id"
                    class="option-item"
                  >
                    <span v-if="option.letter" class="option-letter">{{ option.letter }}.</span>
                    <span>{{ option.label }}</span>
                  </n-checkbox>
                </n-checkbox-group>
              </template>

              <template v-else-if="currentQuestionType === 'fill_blank'">
                <n-input v-model:value="currentAnswer" placeholder="请输入答案" clearable />
              </template>

              <template v-else-if="['short_answer', 'code'].includes(currentQuestionType)">
                <n-input
                  v-model:value="currentAnswer"
                  type="textarea"
                  :rows="currentQuestionType === 'code' ? 10 : 6"
                  placeholder="请输入答案"
                  show-word-limit
                />
              </template>

              <template v-else>
                <n-alert type="info" :closable="false" title="暂不支持的题型，已为您保留题目内容" />
                <p class="question-title">{{ currentQuestion?.content }}</p>
              </template>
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
    </div>

    <AssessmentSubmitConfirm
      :show="showSubmitConfirm"
      title="提交知识测评"
      :answered-count="answeredCount"
      :total="questions.length"
      :unanswered-indices="unansweredIndices"
      :loading="submitting"
      hint="提交后系统会调用 MEFKT 估计知识点掌握度，并异步生成学习报告。"
      loading-text="正在用 MEFKT 估计掌握度..."
      @cancel="showSubmitConfirm = false"
      @close="showSubmitConfirm = false"
      @confirm="submitAnswers"
      @go="handleSubmitConfirmGo"
    />
  </div>
</template>

<script setup>
/**
 * 知识测评视图。
 *
 * :Project: adaptive-edu
 * :File: AssessmentKnowledgeView.vue
 * :Author: Qintsg
 * :Date: 2026-06-13
 */
import { computed, ref, onMounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import {
  NAlert,
  NButton,
  NCard,
  NCheckbox,
  NCheckboxGroup,
  NEmpty,
  NInput,
  NProgress,
  NRadio,
  NRadioGroup,
  NSpin,
  NTag
} from 'naive-ui'

import { useCourseStore } from '@/stores/course'
import { useUserStore } from '@/stores/user'
import { getKnowledgeAssessment, submitKnowledgeAssessment } from '@/api/student/assessment'
import { appMessage } from '@/utils/feedback'
import { renderMarkdownInline } from '@/utils/markdown'
import AssessmentAnswerNavigator from './assessment/AssessmentAnswerNavigator.vue'
import AssessmentSubmitConfirm from './assessment/AssessmentSubmitConfirm.vue'
import { useAssessmentSession } from './assessment/useAssessmentSession'

const router = useRouter()
const route = useRoute()
const courseStore = useCourseStore()
const userStore = useUserStore()

const loading = ref(false)
const submitting = ref(false)
const showSubmitConfirm = ref(false)
const assessmentId = ref(null)
const questions = ref([])

const currentCourseId = computed(() => route.query['course_id'] || courseStore.courseId)
const typeLabelMap = {
  single_choice: '单选题',
  multiple_choice: '多选题',
  true_false: '判断题',
  fill_blank: '填空题',
  short_answer: '简答题',
  code: '编程题'
}

const difficultyLabel = (level) => {
  if (!level) return '中等'
  const map = { easy: '简单', medium: '中等', hard: '困难' }
  return map[level] || level
}

const normalizeTextAnswer = (answer) => {
  return typeof answer === 'string' ? answer.trim() : ''
}

const normalizeKnowledgeOption = (option, optionIndex) => ({
  id: option?.value ?? option?.['option_id'] ?? option?.label ?? option?.content ?? `opt_${optionIndex + 1}`,
  label: option?.label ?? option?.content ?? option?.text ?? option?.value ?? option?.['option_id'] ?? `选项${optionIndex + 1}`,
  letter: option?.letter ?? String.fromCharCode(65 + optionIndex)
})

const normalizeKnowledgeQuestion = (question, questionIndex) => {
  const normalizedId = question?.['question_id'] ?? question?.id ?? questionIndex
  return {
    id: normalizedId,
    title: question?.title ?? question?.content ?? '未命名题目',
    content: question?.content ?? question?.title ?? '未命名题目',
    score: Number(question?.score || 0),
    difficulty: question?.difficulty ?? '',
    questionType: question?.['question_type'] ?? question?.type ?? 'single_choice',
    options: Array.isArray(question?.options)
      ? question.options.map((option, optionIndex) => normalizeKnowledgeOption(option, optionIndex))
      : []
  }
}

const isKnowledgeAnswerFilled = (answer, question) => {
  const type = question?.questionType || 'single_choice'
  if (type === 'multiple_choice') {
    return Array.isArray(answer) && answer.length > 0
  }
  if (['fill_blank', 'short_answer', 'code'].includes(type)) {
    return normalizeTextAnswer(answer).length > 0
  }
  return answer !== '' && answer !== null && answer !== undefined
}

const defaultAnswerByType = (question) => {
  if (question?.questionType === 'multiple_choice') return []
  return ''
}

const session = useAssessmentSession({
  scope: 'knowledge',
  userId: computed(() => userStore.userId),
  courseId: currentCourseId,
  assessmentId,
  questions,
  defaultAnswerForQuestion: defaultAnswerByType,
  isAnswerFilled: isKnowledgeAnswerFilled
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

const totalScore = computed(() => {
  return questions.value.reduce((sum, question) => sum + (Number(question.score) || 0), 0)
})
const currentQuestionType = computed(() => currentQuestion.value?.questionType || 'single_choice')
const displayTitle = computed(() => renderMarkdownInline(currentQuestion.value?.title || currentQuestion.value?.content || ''))
const isCurrentMarked = computed(() =>
  navigationItems.value.some(item => item.index === currentIndex.value && item.marked)
)

/**
 * 加载知识测评题目。
 *
 * :returns: 无返回值。
 */
const loadQuestions = async () => {
  const courseId = currentCourseId.value
  if (!courseId) {
    appMessage.warning('请先选择课程')
    await router.push('/student/course-select')
    return
  }

  loading.value = true
  try {
    const result = await getKnowledgeAssessment(courseId)
    const receivedQuestions = Array.isArray(result?.['questions'])
      ? result['questions']
      : Array.isArray(result)
        ? result
        : []

    assessmentId.value = result?.['assessment_id'] ?? `knowledge_${courseId}`
    questions.value = receivedQuestions.map((question, questionIndex) => normalizeKnowledgeQuestion(question, questionIndex))
    initializeAnswers()
    await promptRestoreDraft()

    if (questions.value.length === 0) {
      appMessage.info('该课程暂无知识测评题目')
    }
  } catch (error) {
    console.error('获取知识测评题目失败:', error)
    if (error.response?.status === 404) {
      appMessage.info('该课程暂未设置知识测评，请先完成能力评测和习惯问卷')
    } else {
      appMessage.error('获取题目失败，请刷新重试')
    }
  } finally {
    loading.value = false
  }
}

/**
 * 进入下一题或打开提交确认。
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
 * 从提交确认弹窗跳转到未答题。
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
  const courseId = currentCourseId.value

  saveCurrentAnswer()
  submitting.value = true
  try {
    const submissionData = {
      course_id: courseId,
      answers: questions.value.map((question, index) => ({
        question_id: question.id,
        answer: normalizeAnswerForSubmit(question.questionType, answers.value[index])
      }))
    }
    const result = await submitKnowledgeAssessment(submissionData)
    markSubmitted()
    showSubmitConfirm.value = false
    appMessage.success('知识测评完成！正在生成学习报告…')
    if (result) {
      try {
        sessionStorage.setItem('assessment_report_data', JSON.stringify(result))
      } catch { /* ignore */ }
    }
    await router.push({
      path: '/student/assessment/report',
      query: { course_id: courseId }
    })
  } catch (error) {
    console.error('提交知识测评失败:', error)
    appMessage.error('提交失败，请重试')
  } finally {
    submitting.value = false
  }
}

/**
 * 提交前的答案规整。
 *
 * :param type: 题型。
 * :param answer: 原始答案。
 * :returns: 后端提交答案。
 */
function normalizeAnswerForSubmit(type, answer) {
  if (type === 'multiple_choice') {
    if (Array.isArray(answer)) return answer
    if (answer === undefined || answer === null || answer === '') return []
    return [answer]
  }
  if (answer === undefined || answer === null) return ''
  if (typeof answer === 'string') return normalizeTextAnswer(answer)
  return answer
}

onMounted(() => {
  loadQuestions()
})
</script>

<style scoped src="./AssessmentKnowledgeView.css"></style>
