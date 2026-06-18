<template>
  <div class="exam-view">
    <n-card class="page-header" shadow="never">
      <div>
        <h2>在线作业</h2>
        <p>查看作业状态、继续未完成草稿，并在完成后进入反馈报告。</p>
      </div>
    </n-card>

    <n-tabs v-model:value="activeTab" class="exam-tabs" type="segment">
      <n-tab-pane
        v-for="group in examGroups"
        :key="group.key"
        :name="group.key"
        :tab="`${group.label} ${group.items.length}`"
      >
        <div v-if="loading" class="exam-list">
          <n-skeleton v-for="index in 3" :key="index" text :repeat="3" animated />
        </div>

        <div v-else-if="group.items.length > 0" class="exam-list">
          <n-card v-for="exam in group.items" :key="exam.examId" class="exam-card" shadow="never">
            <div class="exam-card__content">
              <div class="exam-card__main">
                <div class="exam-card__title-row">
                  <h3>{{ exam.titleText }}</h3>
                  <n-tag :type="exam.statusType" size="small" :bordered="false">
                    {{ exam.statusText }}
                  </n-tag>
                </div>

                <div class="exam-card__meta">
                  <span>
                    <n-icon><Clock /></n-icon>
                    {{ exam.durationMinutes }} 分钟
                  </span>
                  <span>
                    <n-icon><Document /></n-icon>
                    总分 {{ exam.totalScore }}
                  </span>
                  <span>
                    <n-icon><Calendar /></n-icon>
                    {{ exam.deadlineText }}
                  </span>
                  <span v-if="exam.hasDraft">
                    <n-icon><Edit /></n-icon>
                    草稿 {{ exam.draftAnswerCount }} 题
                    <template v-if="exam.draftSavedText"> · {{ exam.draftSavedText }}</template>
                  </span>
                  <span v-if="exam.isSubmitted">
                    <n-icon><Trophy /></n-icon>
                    得分 {{ exam.scoreText }}
                  </span>
                </div>
              </div>

              <div class="exam-card__action">
                <n-button
                  :type="exam.availability === 'completed' ? 'default' : 'primary'"
                  :disabled="exam.actionDisabled"
                  @click="handleExamAction(exam)"
                >
                  {{ exam.actionText }}
                </n-button>
              </div>
            </div>
          </n-card>
        </div>

        <n-empty v-else :description="group.emptyText" />
      </n-tab-pane>
    </n-tabs>
  </div>
</template>

<script setup lang="ts">
/**
 * 作业列表视图。
 *
 * :Project: adaptive-edu
 * :File: ExamView.vue
 * :Author: Qintsg
 * :Date: 2026-06-14
 */
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  NButton,
  NCard,
  NEmpty,
  NIcon,
  NSkeleton,
  NTabPane,
  NTabs,
  NTag
} from 'naive-ui'
import {
  CalendarLtr24Regular as Calendar,
  Clock24Regular as Clock,
  Document24Regular as Document,
  Edit24Regular as Edit,
  Trophy24Regular as Trophy
} from '@vicons/fluent'

import { getExamList } from '@/api/student/exam'
import { useCourseStore } from '@/stores/course'
import { appMessage } from '@/utils/feedback'
import { extractList, normalizeText } from './studentViewUtils'
import {
  groupExamSummaries,
  normalizeExamSummary,
  type ExamAvailability,
  type ExamSummaryModel
} from './exam-list/examListModels'

const router = useRouter()
const courseStore = useCourseStore()
const loading = ref(true)
const activeTab = ref<ExamAvailability>('active')
const exams = ref<ExamSummaryModel[]>([])
const examGroups = computed(() => groupExamSummaries(exams.value))

/**
 * 加载学生作业列表。
 *
 * :returns: 无返回值。
 */
async function loadExamList(): Promise<void> {
  const courseId = normalizeText(courseStore.courseId)
  if (!courseId) {
    loading.value = false
    return
  }

  loading.value = true
  try {
    const examListResponse = await getExamList(courseId)
    const now = Date.now()
    exams.value = extractList(examListResponse, ['exams']).map(exam => normalizeExamSummary(exam, now))
    const firstNonEmptyGroup = examGroups.value.find(group => group.items.length > 0)
    activeTab.value = firstNonEmptyGroup?.key ?? 'active'
  } catch (error) {
    console.error('获取作业列表失败:', error)
    appMessage.error('获取作业列表失败')
  } finally {
    loading.value = false
  }
}

/**
 * 开始或继续作业。
 *
 * :param exam: 作业摘要。
 * :returns: 无返回值。
 */
function startExam(exam: ExamSummaryModel): void {
  void router.push(`/student/exam/${exam.examId}`)
}

/**
 * 查看反馈报告。
 *
 * :param exam: 作业摘要。
 * :returns: 无返回值。
 */
function viewReport(exam: ExamSummaryModel): void {
  void router.push(`/student/feedback/${exam.examId}`)
}

/**
 * 执行作业卡片主操作。
 *
 * :param exam: 作业摘要。
 * :returns: 无返回值。
 */
function handleExamAction(exam: ExamSummaryModel): void {
  if (exam.actionDisabled) return
  if (exam.availability === 'completed') {
    viewReport(exam)
    return
  }
  startExam(exam)
}

onMounted(() => {
  void loadExamList()
})
</script>

<style scoped>
.exam-view {
  padding: 0;
}

.page-header {
  margin-bottom: 20px;
}

.page-header h2 {
  margin: 0 0 8px;
  font-size: 24px;
}

.page-header p {
  margin: 0;
  color: inherit;
  opacity: 0.88;
}

.exam-tabs {
  padding: 18px;
  border: 1px solid var(--border-light);
  border-radius: var(--radius-base);
  background: var(--bg-card);
}

.exam-list {
  display: grid;
  gap: 14px;
  padding: 18px 0 4px;
}

.exam-card {
  border: 1px solid var(--border-light);
  border-radius: var(--radius-base);
  background: var(--bg-soft);
}

.exam-card__content {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 18px;
  align-items: center;
}

.exam-card__main {
  min-width: 0;
}

.exam-card__title-row {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.exam-card__title-row h3 {
  margin: 0;
  color: var(--text-primary);
  font-size: 17px;
  font-weight: 750;
  overflow-wrap: anywhere;
}

.exam-card__meta {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 18px;
  margin-top: 10px;
  color: var(--text-secondary);
  font-size: 13px;
}

.exam-card__meta span {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.exam-card__action {
  display: flex;
  justify-content: flex-end;
}

@media (max-width: 720px) {
  .exam-tabs {
    padding: 12px;
  }

  .exam-card__content {
    grid-template-columns: 1fr;
  }

  .exam-card__action,
  .exam-card__action .n-button {
    width: 100%;
  }
}
</style>
