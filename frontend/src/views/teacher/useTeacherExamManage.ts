/**
 * 教师端作业管理页面状态机。
 *
 * :Project: adaptive-edu
 * :File: useTeacherExamManage.ts
 * :Author: Qintsg
 * :Date: 2026-06-16
 */
import { computed, onMounted, reactive, ref, watch, type ComputedRef, type Ref } from 'vue'
import { useRoute } from 'vue-router'
import type { FormInst, FormRules } from 'naive-ui'
import { appMessage, appDialog } from '@/utils/feedback'
import {
  createExam as apiCreateExam,
  deleteExam as apiDeleteExam,
  getExamDetail,
  getExams,
  publishExam as apiPublishExam,
  unpublishExam as apiUnpublishExam,
  updateExam as apiUpdateExam
} from '@/api/teacher/exam'
import { getMyClasses } from '@/api/teacher/class'
import { getQuestions } from '@/api/teacher/question'
import { useCourseStore } from '@/stores/course'
import { useTeacherExamAnalysis, type UseTeacherExamAnalysisReturn } from './useTeacherExamAnalysis'
import { useTeacherExamGrading, type UseTeacherExamGradingReturn } from './useTeacherExamGrading'
import {
  buildDefaultExamDetail,
  isRecord,
  normalizeClassSummary,
  normalizeExamDetail,
  normalizeExamSummary,
  normalizeIdentifier,
  normalizeListFromPayload,
  normalizePaginatedList,
  normalizeQuestionSummary,
  normalizeText,
  questionTagType,
  questionTypeName,
  type ClassSummary,
  type CreatedExamPayload,
  type CreateExamForm,
  type ExamDetail,
  type ExamMutationPayload,
  type ExamPagination,
  type ExamSummary,
  type OptionalEntityId,
  type QuestionSummary,
  type QuestionTagType
} from './examManageModels'

export type {
  ClassSummary,
  CreateExamForm,
  ExamDetail,
  ExamSummary,
  QuestionSummary
} from './examManageModels'

interface UseTeacherExamManageReturn {
  activeGradingQuestion: UseTeacherExamGradingReturn['activeGradingQuestion']
  activeGradingResult: UseTeacherExamGradingReturn['activeGradingResult']
  activeQuestionIndex: UseTeacherExamGradingReturn['activeQuestionIndex']
  activeTab: Ref<string>
  analysisDialogVisible: UseTeacherExamAnalysisReturn['analysisDialogVisible']
  analysisExam: UseTeacherExamAnalysisReturn['analysisExam']
  analysisLoading: UseTeacherExamAnalysisReturn['analysisLoading']
  analysisStatistics: UseTeacherExamAnalysisReturn['analysisStatistics']
  classes: Ref<ClassSummary[]>
  createForm: CreateExamForm
  createLoading: Ref<boolean>
  createStep: Ref<number>
  deleteExam: (exam: ExamSummary) => Promise<void>
  detailLoading: Ref<boolean>
  editExam: (exam: ExamSummary) => void
  editingExam: Ref<ExamSummary | null>
  examDetail: Ref<ExamDetail>
  examFormRef: Ref<FormInst | null>
  examRules: FormRules
  examTotal: Ref<number>
  exams: Ref<ExamSummary[]>
  filteredQuestionList: ComputedRef<QuestionSummary[]>
  gradingDetail: UseTeacherExamGradingReturn['gradingDetail']
  gradingDialogVisible: UseTeacherExamGradingReturn['gradingDialogVisible']
  gradingExam: UseTeacherExamGradingReturn['gradingExam']
  gradingLoading: UseTeacherExamGradingReturn['gradingLoading']
  gradingResults: UseTeacherExamGradingReturn['gradingResults']
  gradingResultsLoading: UseTeacherExamGradingReturn['gradingResultsLoading']
  gradingSaving: UseTeacherExamGradingReturn['gradingSaving']
  loadExams: () => Promise<void>
  lowScoreStudents: UseTeacherExamAnalysisReturn['lowScoreStudents']
  loading: Ref<boolean>
  manualFeedbackInput: UseTeacherExamGradingReturn['manualFeedbackInput']
  manualScoreInput: UseTeacherExamGradingReturn['manualScoreInput']
  nextCreateStep: () => void
  nextGradingItem: UseTeacherExamGradingReturn['nextGradingItem']
  openAnalysisDialog: UseTeacherExamAnalysisReturn['openAnalysisDialog']
  openCreateDialog: () => void
  openGradingWorkbench: UseTeacherExamGradingReturn['openGradingWorkbench']
  pagination: ExamPagination
  previousCreateStep: () => void
  previousGradingItem: UseTeacherExamGradingReturn['previousGradingItem']
  publishExam: (exam: ExamSummary) => Promise<void>
  questionAccuracyItems: UseTeacherExamAnalysisReturn['questionAccuracyItems']
  questionList: Ref<QuestionSummary[]>
  questionSearchKeyword: Ref<string>
  questionTagType: (type: string) => QuestionTagType
  questionTypeName: (type: string) => string
  randomPickCount: Ref<number>
  randomQuestionType: Ref<string>
  randomSelectQuestions: () => void
  saveCurrentGrade: UseTeacherExamGradingReturn['saveCurrentGrade']
  scoreDistributionItems: UseTeacherExamAnalysisReturn['scoreDistributionItems']
  selectGradingQuestion: UseTeacherExamGradingReturn['selectGradingQuestion']
  selectGradingResult: UseTeacherExamGradingReturn['selectGradingResult']
  selectedQuestionPreview: ComputedRef<QuestionSummary[]>
  showCreateDialog: Ref<boolean>
  showDetailDialog: Ref<boolean>
  submitExam: () => Promise<void>
  unpublishExam: (exam: ExamSummary) => Promise<void>
  viewExam: (exam: ExamSummary) => Promise<void>
}

const defaultCreateForm = (): CreateExamForm => ({
  title: '',
  exam_type: 'chapter',
  target_class: null,
  duration: 60,
  total_score: 100,
  pass_score: 60,
  questions: [],
  description: '',
  publish_after_create: false,
  start_time: null,
  end_time: null
})

const buildExamPayload = (courseId: number, createForm: CreateExamForm): ExamMutationPayload => {
  const payload: ExamMutationPayload = {
    course_id: courseId,
    title: createForm.title,
    exam_type: createForm.exam_type,
    target_class: createForm.target_class || undefined,
    questions: createForm.questions,
    duration: createForm.duration,
    total_score: createForm.total_score,
    pass_score: createForm.pass_score,
    description: createForm.description || undefined
  }
  if (createForm.start_time) payload.start_time = createForm.start_time
  if (createForm.end_time) payload.end_time = createForm.end_time
  return payload
}

export function useTeacherExamManage(): UseTeacherExamManageReturn {
  const route = useRoute()
  const courseStore = useCourseStore()
  const currentCourseId = computed(() => courseStore.courseId)
  const routeCourseId = computed(() => {
    const routeCourseValue = normalizeIdentifier(route.params.courseId)
    return typeof routeCourseValue === 'number' ? routeCourseValue : null
  })

  const activeTab = ref('list')
  const loading = ref(true)
  const pagination = reactive<ExamPagination>({ page: 1, pageSize: 10 })
  const examTotal = ref(0)
  const exams = ref<ExamSummary[]>([])
  const editingExam = ref<ExamSummary | null>(null)
  const classes = ref<ClassSummary[]>([])
  const showCreateDialog = ref(false)
  const createLoading = ref(false)
  const createStep = ref(1)
  const examFormRef = ref<FormInst | null>(null)
  const createForm = reactive<CreateExamForm>(defaultCreateForm())
  const randomPickCount = ref(5)
  const randomQuestionType = ref('')
  const questionList = ref<QuestionSummary[]>([])
  const questionSearchKeyword = ref('')
  const showDetailDialog = ref(false)
  const examDetail = ref<ExamDetail>(buildDefaultExamDetail())
  const detailLoading = ref(false)

  const examRules: FormRules = {
    title: [{ required: true, message: '请输入作业名称', trigger: 'blur' }],
    exam_type: [{ required: true, message: '请选择作业类型', trigger: 'change' }],
    questions: [{ type: 'array', required: true, min: 1, message: '请至少选择一道题目', trigger: 'change' }]
  }

  const filteredQuestionList = computed<QuestionSummary[]>(() => {
    const keyword = normalizeText(questionSearchKeyword.value).toLowerCase()
    const keywordFiltered = keyword
      ? questionList.value.filter(item => item.searchText.includes(keyword))
      : questionList.value
    return randomQuestionType.value
      ? keywordFiltered.filter(item => item.type === randomQuestionType.value)
      : keywordFiltered
  })
  const selectedQuestionPreview = computed<QuestionSummary[]>(() => {
    const selectedIdSet = new Set(createForm.questions)
    return questionList.value.filter(item => selectedIdSet.has(item.id))
  })

  async function ensureCourseId(): Promise<number | null> {
    if (routeCourseId.value) return courseStore.ensureCourse(routeCourseId.value)
    if (currentCourseId.value) return currentCourseId.value
    await courseStore.fetchCourses()
    return currentCourseId.value
  }

  async function loadExams(): Promise<void> {
    const courseId = await ensureCourseId()
    if (!courseId) {
      exams.value = []
      examTotal.value = 0
      loading.value = false
      return
    }
    loading.value = true
    try {
      const examResponse = await getExams(courseId, { page: pagination.page, page_size: pagination.pageSize })
      const normalizedExamList = normalizePaginatedList(examResponse, 'exams', (exam, index) => normalizeExamSummary(exam, index))
      exams.value = normalizedExamList.items
      examTotal.value = normalizedExamList.total
    } catch (error) {
      console.error('获取作业列表失败:', error)
    } finally {
      loading.value = false
    }
  }

  async function loadClasses(): Promise<void> {
    try {
      classes.value = normalizeListFromPayload(await getMyClasses(), 'classes', (item, index) => normalizeClassSummary(item, index))
    } catch (error) {
      console.error('获取班级列表失败:', error)
    }
  }

  async function loadQuestionList(): Promise<void> {
    const courseId = await ensureCourseId()
    if (!courseId) {
      questionList.value = []
      return
    }
    try {
      questionList.value = normalizeListFromPayload(
        await getQuestions({ course_id: courseId, page: 1, page_size: 100, size: 100 }),
        'questions',
        (question, index) => normalizeQuestionSummary(question, index)
      )
    } catch (error) {
      console.error('获取题目列表失败:', error)
    }
  }

  const analysisState = useTeacherExamAnalysis()
  const gradingState = useTeacherExamGrading({ loadExams })

  const openCreateDialog = (): void => {
    editingExam.value = null
    resetCreateForm()
    createStep.value = 1
    showCreateDialog.value = true
  }

  const viewExam = async (exam: ExamSummary): Promise<void> => {
    showDetailDialog.value = true
    detailLoading.value = true
    try {
      examDetail.value = normalizeExamDetail(await getExamDetail(exam.id))
    } catch (error) {
      console.error('获取作业详情失败:', error)
      examDetail.value = normalizeExamDetail(exam)
    } finally {
      detailLoading.value = false
    }
  }

  const editExam = (exam: ExamSummary): void => {
    editingExam.value = exam
    Object.assign(createForm, {
      title: exam.title,
      exam_type: exam.examType,
      target_class: exam.targetClassId || null,
      duration: exam.durationMinutes,
      total_score: exam.totalScore,
      pass_score: exam.passScore || 60,
      questions: exam.questionIds || [],
      description: exam.description || '',
      publish_after_create: false,
      start_time: exam.startTimeValue,
      end_time: exam.endTimeValue
    })
    createStep.value = 1
    showCreateDialog.value = true
  }

  function resetCreateForm(): void {
    Object.assign(createForm, defaultCreateForm())
  }

  const canMoveToNextStep = (): boolean => {
    if (createStep.value === 1 && (!createForm.title || !createForm.exam_type)) {
      appMessage.warning('请先填写作业名称和类型')
      return false
    }
    if (createStep.value === 2 && !createForm.questions.length) {
      appMessage.warning('请至少选择一道题目')
      return false
    }
    if (createStep.value === 3 && createForm.pass_score > createForm.total_score) {
      appMessage.warning('及格分不能超过总分')
      return false
    }
    return true
  }

  const nextCreateStep = (): void => {
    if (!canMoveToNextStep()) return
    createStep.value = Math.min(createStep.value + 1, 4)
  }

  const previousCreateStep = (): void => {
    createStep.value = Math.max(createStep.value - 1, 1)
  }

  const randomSelectQuestions = (): void => {
    const selectedIdSet = new Set(createForm.questions)
    const candidates = filteredQuestionList.value.filter(item => !selectedIdSet.has(item.id))
    const pickedQuestions = [...candidates]
      .sort(() => Math.random() - 0.5)
      .slice(0, Math.max(randomPickCount.value, 0))
    if (!pickedQuestions.length) {
      appMessage.warning('当前筛选条件下没有可追加的题目')
      return
    }
    createForm.questions = [...createForm.questions, ...pickedQuestions.map(item => item.id)]
    appMessage.success(`已随机加入 ${pickedQuestions.length} 道题目`)
  }

  async function resolvePublishClassId(preferredClassId?: OptionalEntityId): Promise<OptionalEntityId> {
    if (preferredClassId) return preferredClassId
    if (createForm.target_class) return createForm.target_class
    if (!classes.value.length) await loadClasses()
    if (classes.value.length === 1) return classes.value[0].id
    appMessage.warning('请选择班级后再发布作业')
    return null
  }

  const publishExam = async (exam: ExamSummary): Promise<void> => {
    try {
      const classId = await resolvePublishClassId(exam.targetClassId)
      if (!classId) return
      await apiPublishExam(exam.id, { class_id: classId })
      appMessage.success('作业发布成功')
      await loadExams()
    } catch (error) {
      console.error('发布作业失败:', error)
      appMessage.error('发布作业失败')
    }
  }

  async function publishCreatedExam(createdExam: CreatedExamPayload): Promise<boolean> {
    const examId = normalizeIdentifier(createdExam.exam_id ?? createdExam.id)
    if (!examId) return false
    const classId = await resolvePublishClassId(createForm.target_class)
    if (!classId) return false
    await apiPublishExam(examId, {
      class_id: classId,
      start_time: createForm.start_time || undefined,
      end_time: createForm.end_time || undefined
    })
    return true
  }

  const submitExam = async (): Promise<void> => {
    const courseId = await ensureCourseId()
    if (!courseId) {
      appMessage.warning('请先在右上角选择课程')
      return
    }
    try {
      await examFormRef.value?.validate()
    } catch {
      return
    }
    createLoading.value = true
    try {
      const payload = buildExamPayload(courseId, createForm)
      if (editingExam.value) {
        await apiUpdateExam(editingExam.value.id, payload)
        appMessage.success('作业更新成功')
      } else {
        const createdExam = await apiCreateExam(payload)
        if (createForm.publish_after_create && isRecord(createdExam)) {
          const published = await publishCreatedExam(createdExam)
          appMessage.success(published ? '作业创建并发布成功' : '作业创建成功，请选择班级后发布')
        } else {
          appMessage.success('作业创建成功')
        }
      }
      showCreateDialog.value = false
      editingExam.value = null
      resetCreateForm()
      await loadExams()
    } catch (error) {
      console.error('保存作业失败:', error)
      appMessage.error('保存作业失败')
    } finally {
      createLoading.value = false
    }
  }

  const unpublishExam = async (exam: ExamSummary): Promise<void> => {
    try {
      await appDialog.confirm('确定取消发布该作业吗？', '提示', { type: 'warning' })
      await apiUnpublishExam(exam.id)
      appMessage.success('已取消发布')
      await loadExams()
    } catch (error) {
      if (error !== 'cancel') console.error('取消发布失败:', error)
    }
  }

  const deleteExam = async (exam: ExamSummary): Promise<void> => {
    try {
      await appDialog.confirm('确定删除该作业吗？此操作不可恢复。', '删除确认', { type: 'warning' })
      await apiDeleteExam(exam.id)
      appMessage.success('删除成功')
      await loadExams()
    } catch (error) {
      if (error !== 'cancel') {
        console.error('删除作业失败:', error)
        appMessage.error('删除作业失败')
      }
    }
  }

  onMounted(() => {
    void loadExams()
    void loadClasses()
    void loadQuestionList()
  })

  watch([currentCourseId, routeCourseId], async ([courseId, routeId], [previousCourseId, previousRouteId]) => {
    if (routeId && routeId !== previousRouteId) await courseStore.ensureCourse(routeId)
    if (courseId && courseId !== previousCourseId) {
      pagination.page = 1
      await loadExams()
      await loadQuestionList()
    }
  })

  return {
    ...analysisState,
    ...gradingState,
    activeTab,
    classes,
    createForm,
    createLoading,
    createStep,
    deleteExam,
    detailLoading,
    editExam,
    editingExam,
    examDetail,
    examFormRef,
    examRules,
    examTotal,
    exams,
    filteredQuestionList,
    loadExams,
    loading,
    openCreateDialog,
    pagination,
    previousCreateStep,
    nextCreateStep,
    publishExam,
    questionList,
    questionSearchKeyword,
    questionTagType,
    questionTypeName,
    randomPickCount,
    randomQuestionType,
    randomSelectQuestions,
    selectedQuestionPreview,
    showCreateDialog,
    showDetailDialog,
    submitExam,
    unpublishExam,
    viewExam
  }
}
