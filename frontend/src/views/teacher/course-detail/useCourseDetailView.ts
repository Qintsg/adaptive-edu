/**
 * 课程详情页状态与行为。
 *
 * :Project: adaptive-edu
 * :File: useCourseDetailView.ts
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { getCourseDetail } from '@/api/teacher/course'
import { createClass as apiCreateClass, deleteClass as apiDeleteClass, getMyClasses } from '@/api/teacher/class'
import { getExams } from '@/api/teacher/exam'
import { getKnowledgePoints, getKnowledgeRelations } from '@/api/teacher/knowledge'
import { getQuestions } from '@/api/teacher/question'
import { appDialog, appMessage } from '@/utils/feedback'
import { normalizeIdentifier, normalizeText, type Identifier } from '../teacherViewUtils'
import {
  normalizeClassSummary,
  normalizeCourseInfo,
  normalizeExamSummary,
  normalizeKnowledgePoint,
  normalizeKnowledgeRelation,
  normalizePaginatedRows,
  normalizeQuestionSummary,
  type ClassForm,
  type ClassRow,
  type CourseInfo,
  type CourseStats,
  type ExamRow,
  type KnowledgePointRow,
  type KnowledgeRelationRow,
  type QuestionRow
} from './courseDetailModels'

interface QuestionFilter {
  type: string
  keyword: string
  page: number
}

/**
 * 创建课程详情页状态。
 *
 * :returns: 课程详情页模板所需状态与行为。
 */
export function useCourseDetailView() {
  const route = useRoute()
  const router = useRouter()
  const courseId = computed(() => normalizeIdentifier(route.params.courseId))
  const activeTab = ref('classes')
  const courseInfo = ref<CourseInfo>(normalizeCourseInfo(null, courseId.value))
  const stats = reactive<CourseStats>({ classCount: 0, knowledgeCount: 0, questionCount: 0, examCount: 0 })
  const classes = ref<ClassRow[]>([])
  const classLoading = ref(false)
  const showCreateClassDialog = ref(false)
  const classForm = reactive<ClassForm>({ name: '', semester: '' })
  const knowledgePoints = ref<KnowledgePointRow[]>([])
  const knowledgeRelations = ref<KnowledgeRelationRow[]>([])
  const knowledgeLoading = ref(false)
  const knowledgeViewMode = ref<'graph' | 'list'>('graph')
  const questions = ref<QuestionRow[]>([])
  const questionLoading = ref(false)
  const questionTotal = ref(0)
  const questionFilter = reactive<QuestionFilter>({ type: '', keyword: '', page: 1 })
  const exams = ref<ExamRow[]>([])
  const examLoading = ref(false)

  const graphData = computed(() => {
    const pointIdMap = new Map<string, string>()
    const nodes = knowledgePoints.value.map(point => {
      const id = String(point.id)
      pointIdMap.set(id, id)
      if (point.name) pointIdMap.set(point.name, id)
      return { id, name: point.name, chapter: point.chapter, description: point.description }
    })
    const edges = knowledgeRelations.value
      .map(relation => {
        const source = pointIdMap.get(relation.sourceKey) || pointIdMap.get(relation.sourceName) || relation.sourceKey || relation.sourceName
        const target = pointIdMap.get(relation.targetKey) || pointIdMap.get(relation.targetName) || relation.targetKey || relation.targetName
        return source && target ? { source: String(source), target: String(target), relation_type: relation.relationType } : null
      })
      .filter((edge): edge is { source: string; target: string; relation_type: string } => Boolean(edge))
    return { nodes, edges }
  })

  /**
   * 获取当前课程 ID。
   *
   * :returns: 课程 ID。
   */
  function requireCourseId(): Identifier | null {
    if (!courseId.value) appMessage.warning('缺少课程ID')
    return courseId.value
  }

  /**
   * 加载课程详情。
   *
   * :returns: 无返回值。
   */
  async function loadCourseDetail(): Promise<void> {
    const id = requireCourseId()
    if (!id) return
    try {
      courseInfo.value = normalizeCourseInfo(await getCourseDetail(id), id)
    } catch (error) {
      console.error('获取课程详情失败:', error)
    }
  }

  /**
   * 加载班级列表。
   *
   * :returns: 无返回值。
   */
  async function loadClasses(): Promise<void> {
    const id = requireCourseId()
    if (!id) return
    classLoading.value = true
    try {
      const classList = normalizePaginatedRows(await getMyClasses({ course_id: id }), ['classes', 'results'], normalizeClassSummary)
      classes.value = classList.items
      stats.classCount = classList.total
    } catch (error) {
      console.error('获取班级列表失败:', error)
    } finally {
      classLoading.value = false
    }
  }

  /**
   * 加载知识图谱数据。
   *
   * :returns: 无返回值。
   */
  async function loadKnowledge(): Promise<void> {
    const id = requireCourseId()
    if (!id) return
    knowledgeLoading.value = true
    try {
      const [pointsRes, relationsRes] = await Promise.all([getKnowledgePoints(id), getKnowledgeRelations(id)])
      knowledgePoints.value = normalizePaginatedRows(pointsRes, ['points', 'results'], normalizeKnowledgePoint).items
      knowledgeRelations.value = normalizePaginatedRows(relationsRes, ['relations', 'results'], normalizeKnowledgeRelation).items
      stats.knowledgeCount = knowledgePoints.value.length
    } catch (error) {
      console.error('获取知识点失败:', error)
    } finally {
      knowledgeLoading.value = false
    }
  }

  /**
   * 加载题目列表。
   *
   * :returns: 无返回值。
   */
  async function loadQuestions(): Promise<void> {
    const id = requireCourseId()
    if (!id) return
    questionLoading.value = true
    try {
      const params: Record<string, string | number> = { course_id: id, page: questionFilter.page, page_size: 10 }
      if (questionFilter.type) {
        params.question_type = questionFilter.type
        params.type = questionFilter.type
      }
      const keyword = normalizeText(questionFilter.keyword)
      if (keyword) params.keyword = keyword
      const questionList = normalizePaginatedRows(await getQuestions(params), ['questions', 'results'], normalizeQuestionSummary)
      questions.value = questionList.items
      questionTotal.value = questionList.total
      stats.questionCount = questionList.total
    } catch (error) {
      console.error('获取题目失败:', error)
    } finally {
      questionLoading.value = false
    }
  }

  /**
   * 加载作业列表。
   *
   * :returns: 无返回值。
   */
  async function loadExams(): Promise<void> {
    const id = requireCourseId()
    if (!id) return
    examLoading.value = true
    try {
      exams.value = normalizePaginatedRows(await getExams(id), ['exams', 'results'], normalizeExamSummary).items
      stats.examCount = exams.value.length
    } catch (error) {
      console.error('获取作业列表失败:', error)
    } finally {
      examLoading.value = false
    }
  }

  function goBack(): void { void router.push('/teacher/courses') }
  function editCourse(): void { void router.push(`/teacher/courses/${courseId.value}/edit`) }
  function viewClass(row: ClassRow): void { void router.push(`/teacher/classes/${row.id}`) }
  function openQuestions(): void { void router.push(`/teacher/courses/${courseId.value}/workspace/questions`) }
  function openExams(): void { void router.push('/teacher/exams') }
  function handleSaveGraph(): void { appMessage.success('图谱数据已保存') }

  /**
   * 创建班级。
   *
   * :returns: 无返回值。
   */
  async function createClass(): Promise<void> {
    const id = requireCourseId()
    const className = normalizeText(classForm.name)
    if (!id || !className) {
      appMessage.warning('请输入班级名称')
      return
    }
    try {
      await apiCreateClass({ class_name: className, semester: normalizeText(classForm.semester), course_id: id })
      appMessage.success('班级创建成功')
      showCreateClassDialog.value = false
      classForm.name = ''
      classForm.semester = ''
      await loadClasses()
    } catch (error) {
      console.error('创建班级失败:', error)
      appMessage.error('创建班级失败')
    }
  }

  /**
   * 删除班级。
   *
   * :param row: 班级行。
   * :returns: 无返回值。
   */
  async function deleteClass(row: ClassRow): Promise<void> {
    try {
      await appDialog.confirm(`确定删除班级“${row.name}”吗？`, '删除确认', { type: 'warning' })
      await apiDeleteClass(row.id)
      appMessage.success('删除成功')
      await loadClasses()
    } catch (error) {
      if (error !== 'cancel') appMessage.error('删除失败')
    }
  }

  onMounted(() => {
    void loadCourseDetail()
    void loadClasses()
    void loadKnowledge()
    void loadQuestions()
    void loadExams()
  })

  return {
    activeTab,
    classForm,
    classLoading,
    classes,
    courseId,
    courseInfo,
    createClass,
    deleteClass,
    editCourse,
    examLoading,
    exams,
    goBack,
    graphData,
    handleSaveGraph,
    knowledgeLoading,
    knowledgePoints,
    knowledgeViewMode,
    loadQuestions,
    openExams,
    openQuestions,
    questionFilter,
    questionLoading,
    questionTotal,
    questions,
    showCreateClassDialog,
    stats,
    viewClass
  }
}
