/**
 * 教师端题库管理页面状态机。
 *
 * :Project: adaptive-edu
 * :File: useTeacherQuestionList.ts
 * :Author: Qintsg
 * :Date: 2026-06-16
 */
import { computed, onMounted, reactive, ref, watch, type ComputedRef, type Ref } from 'vue'
import { useRoute } from 'vue-router'
import type { FormInst, FormRules, PaginationProps, UploadFileInfo } from 'naive-ui'

import { useServerTable, type ServerTableQuery } from '@/composables/useServerTable'
import { appDialog, appMessage } from '@/utils/feedback'
import {
  createQuestion,
  deleteQuestion as apiDeleteQuestion,
  getQuestionDetail,
  getQuestionTemplate,
  getQuestions,
  importQuestions,
  updateQuestion,
  type QuestionMutationPayload
} from '@/api/teacher/question'
import { getKnowledgePoints } from '@/api/teacher/knowledge'
import { useCourseStore } from '@/stores/course'
import {
  applyAnswerToQuestionForm,
  buildDefaultQuestionForm,
  buildKnowledgePointTreeOptions,
  difficultyOptions,
  formatAccuracyText,
  formatScoreText,
  getDifficultyTagType,
  getOptionLabel,
  type DifficultyType,
  type KnowledgePointOption,
  type QuestionForm,
  type QuestionImportPreview,
  type QuestionRecord,
  type QuestionType,
  normalizeKnowledgePointListPayload,
  normalizeQuestionImportResponse,
  normalizeQuestionListPayload,
  normalizeQuestionRecord,
  normalizeText,
  questionTypeOptions,
  resolveQuestionFormAnswerText,
  supportsOptions
} from './questionListModels'

type CourseIdentifier = number | null
type UnknownRecord = Record<string, unknown>

interface QuestionFilter extends Record<string, unknown> {
  questionType: QuestionType | ''
  difficulty: DifficultyType | ''
  pointId: string
  keyword: string
}

export interface UseTeacherQuestionListReturn {
  addOption: () => void
  closeCreateDialog: () => void
  closeImportDialog: () => void
  confirmImport: () => Promise<void>
  deleteQuestion: (questionRecord: QuestionRecord) => Promise<void>
  difficultyOptions: typeof difficultyOptions
  downloadTemplate: () => Promise<void>
  editQuestion: (questionRecord: QuestionRecord) => Promise<void>
  editingQuestionRecord: Ref<QuestionRecord | null>
  fileList: Ref<UploadFileInfo[]>
  formatAccuracyText: typeof formatAccuracyText
  formatScoreText: typeof formatScoreText
  getDifficultyTagType: typeof getDifficultyTagType
  getOptionLabel: typeof getOptionLabel
  handleImportFile: (uploadEvent: unknown) => void
  handleQuestionSearch: () => void
  importDialogVisible: Ref<boolean>
  importFile: Ref<File | null>
  importPreview: Ref<QuestionImportPreview | null>
  importSubmitting: Ref<boolean>
  isQuestionDialogVisible: Ref<boolean>
  knowledgePointOptions: Ref<KnowledgePointOption[]>
  knowledgePointTreeOptions: ComputedRef<Array<Record<string, unknown>>>
  loadError: Ref<unknown>
  loading: Ref<boolean>
  openCreateDialog: () => void
  openImportDialog: () => void
  pagination: ComputedRef<PaginationProps>
  previewImport: () => Promise<void>
  questionFilter: QuestionFilter
  questionForm: QuestionForm
  questionFormRef: Ref<FormInst | null>
  questionRecords: Ref<QuestionRecord[]>
  questionRules: FormRules
  questionTypeOptions: typeof questionTypeOptions
  removeOption: (optionIndex: number) => void
  saveLoading: Ref<boolean>
  saveQuestion: () => Promise<void>
  supportsOptions: typeof supportsOptions
  templateDownloading: Ref<boolean>
  totalQuestionCount: ComputedRef<number>
}

const isRecord = (rawValue: unknown): rawValue is UnknownRecord => {
  return Boolean(rawValue) && typeof rawValue === 'object'
}

const isFile = (rawValue: unknown): rawValue is File => rawValue instanceof File

const importFileExtensions = new Set(['json', 'csv', 'xlsx', 'xls'])

const normalizeQuestionId = (value: string): number | string => {
  const parsedValue = Number(value)
  return Number.isFinite(parsedValue) ? parsedValue : value
}

function extractUploadFile(uploadEvent: unknown): File | null {
  if (isFile(uploadEvent)) return uploadEvent
  const eventRecord = isRecord(uploadEvent) ? uploadEvent : {}
  const uploadFileRecord = isRecord(eventRecord.file) ? eventRecord.file : {}
  const nestedFile = uploadFileRecord.file ?? uploadFileRecord.raw
  if (isFile(nestedFile)) return nestedFile
  return isFile(eventRecord.file) ? eventRecord.file : null
}

function hasAllowedImportExtension(file: File): boolean {
  const extensionName = file.name.split('.').pop()?.toLowerCase() ?? ''
  return importFileExtensions.has(extensionName)
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

export function useTeacherQuestionList(): UseTeacherQuestionListReturn {
  const route = useRoute()
  const courseStore = useCourseStore()

  const currentCourseId = computed(() => courseStore.courseId)
  const routeCourseId = computed(() => {
    const routeCourseIdText = normalizeText(route.params.courseId)
    const parsedCourseId = Number(routeCourseIdText)
    return Number.isFinite(parsedCourseId) && parsedCourseId > 0 ? parsedCourseId : null
  })

  const saveLoading = ref(false)
  const templateDownloading = ref(false)
  const questionFormRef = ref<FormInst | null>(null)
  const questionForm = reactive<QuestionForm>(buildDefaultQuestionForm())
  const knowledgePointOptions = ref<KnowledgePointOption[]>([])
  const isQuestionDialogVisible = ref(false)
  const editingQuestionRecord = ref<QuestionRecord | null>(null)
  const importDialogVisible = ref(false)
  const importSubmitting = ref(false)
  const importPreview = ref<QuestionImportPreview | null>(null)
  const importFile = ref<File | null>(null)
  const fileList = ref<UploadFileInfo[]>([])

  const questionFilter: QuestionFilter = reactive({
    questionType: '',
    difficulty: '',
    pointId: '',
    keyword: ''
  })

  const questionRules: FormRules = {
    questionType: [{ required: true, message: '请选择题目类型', trigger: 'change' }],
    contentText: [{ required: true, message: '请输入题目内容', trigger: 'blur' }]
  }

  const knowledgePointNameMap = computed<Record<string, string>>(() => {
    const pointNameById: Record<string, string> = {}
    knowledgePointOptions.value.forEach((knowledgePoint) => {
      pointNameById[knowledgePoint.pointId] = knowledgePoint.pointName
    })
    return pointNameById
  })

  const knowledgePointTreeOptions = computed(() => buildKnowledgePointTreeOptions(knowledgePointOptions.value))

  const ensureCourseId = async (): Promise<CourseIdentifier> => {
    if (routeCourseId.value) return courseStore.ensureCourse(routeCourseId.value)
    if (currentCourseId.value) return currentCourseId.value

    await courseStore.fetchCourses()
    return currentCourseId.value
  }

  async function loadQuestionRows(
    query: ServerTableQuery,
    filters: QuestionFilter
  ): Promise<{ rows: QuestionRecord[], total: number }> {
    const courseId = await ensureCourseId()
    if (!courseId) {
      return { rows: [], total: 0 }
    }

    const queryParams: Record<string, string | number> = {
      course_id: courseId,
      page: query.page,
      size: query.pageSize
    }
    if (filters.questionType) queryParams.type = filters.questionType
    if (filters.difficulty) queryParams.difficulty = filters.difficulty
    if (filters.pointId) queryParams.point_id = filters.pointId
    if (filters.keyword) queryParams.keyword = filters.keyword

    const questionListPayload = normalizeQuestionListPayload(
      await getQuestions(queryParams),
      knowledgePointNameMap.value
    )
    return {
      rows: questionListPayload.records,
      total: questionListPayload.totalCount || questionListPayload.records.length
    }
  }

  const questionTable = useServerTable<QuestionRecord, QuestionFilter>({
    initialPageSize: 10,
    pageSizes: [10, 20, 50],
    filters: questionFilter,
    load: loadQuestionRows
  })

  const totalQuestionCount = computed(() => Number(questionTable.pagination.value.itemCount ?? 0))

  const resetQuestionForm = (): void => {
    Object.assign(questionForm, buildDefaultQuestionForm())
  }

  const openCreateDialog = (): void => {
    editingQuestionRecord.value = null
    resetQuestionForm()
    isQuestionDialogVisible.value = true
  }

  const loadQuestions = async (): Promise<void> => {
    await questionTable.refresh()
  }

  const loadKnowledgePoints = async (): Promise<void> => {
    const courseId = await ensureCourseId()
    if (!courseId) {
      knowledgePointOptions.value = []
      return
    }
    try {
      knowledgePointOptions.value = normalizeKnowledgePointListPayload(
        await getKnowledgePoints(courseId)
      )
    } catch (error) {
      console.error('获取知识点列表失败:', error)
    }
  }

  const handleQuestionSearch = (): void => {
    void questionTable.resetAndRefresh()
  }

  const addOption = (): void => {
    questionForm.optionTextList.push('')
  }

  const removeOption = (optionIndex: number): void => {
    questionForm.optionTextList.splice(optionIndex, 1)
    const optionLabel = getOptionLabel(optionIndex)
    questionForm.multipleAnswerList = questionForm.multipleAnswerList.filter(answer => answer !== optionLabel)
    if (questionForm.singleAnswer === optionLabel) {
      questionForm.singleAnswer = 'A'
    }
  }

  const editQuestion = async (questionRecord: QuestionRecord): Promise<void> => {
    try {
      const questionDetail = normalizeQuestionRecord(
        await getQuestionDetail(normalizeQuestionId(questionRecord.questionId)),
        knowledgePointNameMap.value
      )
      editingQuestionRecord.value = questionDetail
      resetQuestionForm()
      Object.assign(questionForm, {
        questionType: questionDetail.questionTypeText,
        contentText: questionDetail.contentFullText || questionDetail.contentText,
        optionTextList: [...questionDetail.optionTextList],
        analysisText: questionDetail.analysisText,
        difficultyText: questionDetail.difficultyText,
        scoreValue: questionDetail.scoreValue ?? 1,
        pointIdList: [...questionDetail.pointIdList]
      })
      applyAnswerToQuestionForm(questionForm, questionDetail.answerText)
      isQuestionDialogVisible.value = true
    } catch (error) {
      console.error('获取题目详情失败:', error)
      appMessage.error('加载题目详情失败，请稍后重试')
    }
  }

  const closeCreateDialog = (): void => {
    isQuestionDialogVisible.value = false
    editingQuestionRecord.value = null
    resetQuestionForm()
  }

  const ensureQuestionAnswer = (): boolean => {
    const answerText = resolveQuestionFormAnswerText(questionForm).trim()
    if (!answerText) {
      appMessage.warning('请填写正确答案')
      return false
    }
    if (supportsOptions(questionForm.questionType)) {
      const optionCount = questionForm.optionTextList.map(option => option.trim()).filter(Boolean).length
      if (optionCount < 2) {
        appMessage.warning('选择题至少需要 2 个选项')
        return false
      }
    }
    return true
  }

  const buildQuestionAnswerPayload = (): string | { answer: string } | { answers: string[] } => {
    if (questionForm.questionType === 'multiple_choice') {
      return { answers: [...questionForm.multipleAnswerList] }
    }
    if (questionForm.questionType === 'true_false') {
      return { answer: questionForm.trueFalseAnswer }
    }
    return resolveQuestionFormAnswerText(questionForm)
  }

  const buildQuestionMutationPayload = async (): Promise<QuestionMutationPayload | null> => {
    const courseId = await ensureCourseId()
    if (!courseId) {
      appMessage.warning('请先选择课程')
      return null
    }
    if (!ensureQuestionAnswer()) return null

    const requestPayload: QuestionMutationPayload = {
      course_id: courseId,
      type: questionForm.questionType,
      content: questionForm.contentText,
      answer: buildQuestionAnswerPayload(),
      analysis: questionForm.analysisText,
      difficulty: questionForm.difficultyText,
      score: questionForm.scoreValue,
      points: questionForm.pointIdList
    }

    if (supportsOptions(questionForm.questionType)) {
      requestPayload.options = questionForm.optionTextList
        .map((optionText) => normalizeText(optionText).trim())
        .filter(Boolean)
        .map((contentText, optionIndex) => ({
          label: getOptionLabel(optionIndex),
          value: getOptionLabel(optionIndex),
          content: contentText
        }))
    }
    return requestPayload
  }

  const saveQuestion = async (): Promise<void> => {
    const questionFormElement = questionFormRef.value
    if (!questionFormElement) return

    try {
      await questionFormElement.validate()
    } catch {
      return
    }

    saveLoading.value = true
    try {
      const requestPayload = await buildQuestionMutationPayload()
      if (!requestPayload) return

      if (editingQuestionRecord.value) {
        await updateQuestion(normalizeQuestionId(editingQuestionRecord.value.questionId), requestPayload)
      } else {
        await createQuestion(requestPayload)
      }

      appMessage.success(editingQuestionRecord.value ? '题目更新成功' : '题目创建成功')
      closeCreateDialog()
      await loadQuestions()
    } catch (error) {
      console.error('保存题目失败:', error)
      appMessage.error('保存题目失败')
    } finally {
      saveLoading.value = false
    }
  }

  const deleteQuestion = async (questionRecord: QuestionRecord): Promise<void> => {
    try {
      await appDialog.confirm('确定删除该题目吗？', '删除确认', { type: 'warning' })
      await apiDeleteQuestion(normalizeQuestionId(questionRecord.questionId))
      appMessage.success('删除成功')
      await loadQuestions()
    } catch (error) {
      if (error !== 'cancel') {
        console.error('删除题目失败:', error)
      }
    }
  }

  function openImportDialog(): void {
    importDialogVisible.value = true
    importPreview.value = null
    importFile.value = null
    fileList.value = []
  }

  function closeImportDialog(): void {
    importDialogVisible.value = false
    importPreview.value = null
    importFile.value = null
    fileList.value = []
  }

  function handleImportFile(uploadEvent: unknown): void {
    const eventRecord = isRecord(uploadEvent) ? uploadEvent : {}
    const nextFileList = Array.isArray(eventRecord.fileList)
      ? eventRecord.fileList as UploadFileInfo[]
      : []
    fileList.value = nextFileList.slice(-1)
    const uploadFile = extractUploadFile(uploadEvent)
    if (!uploadFile) return
    if (!hasAllowedImportExtension(uploadFile)) {
      appMessage.warning('仅支持 JSON、CSV 或 Excel 文件')
      importFile.value = null
      fileList.value = []
      return
    }
    importFile.value = uploadFile
    importPreview.value = null
  }

  async function previewImport(): Promise<void> {
    const courseId = await ensureCourseId()
    if (!courseId) {
      appMessage.warning('请先选择课程')
      return
    }
    if (!importFile.value) {
      appMessage.warning('请选择导入文件')
      return
    }
    importSubmitting.value = true
    try {
      const response = normalizeQuestionImportResponse(await importQuestions(courseId, importFile.value, false))
      importPreview.value = response.preview
      if (response.preview.rowErrors.length) {
        appMessage.warning('导入文件存在逐行错误，请修正后重新上传')
      } else {
        appMessage.success('题库导入预览已生成')
      }
    } catch (error) {
      console.error('生成题库导入预览失败:', error)
      appMessage.error('生成题库导入预览失败')
    } finally {
      importSubmitting.value = false
    }
  }

  async function confirmImport(): Promise<void> {
    const courseId = await ensureCourseId()
    if (!courseId) {
      appMessage.warning('请先选择课程')
      return
    }
    if (!importFile.value) {
      appMessage.warning('请选择导入文件')
      return
    }
    if (!importPreview.value) {
      await previewImport()
      return
    }
    if (!importPreview.value.canConfirm) {
      appMessage.warning('当前导入预览还有错误，不能确认入库')
      return
    }

    importSubmitting.value = true
    try {
      await appDialog.confirm(
        `确认导入 ${importPreview.value.validCount} 道题吗？重复题干将自动跳过。`,
        '确认导入题库'
      )
      const response = normalizeQuestionImportResponse(await importQuestions(courseId, importFile.value, true))
      if (response.confirmRequired) {
        importPreview.value = response.preview
        appMessage.warning('导入仍需确认，请检查预览')
        return
      }
      appMessage.success(`题库导入成功：新增 ${response.createdCount} 题，跳过重复 ${response.skippedDuplicates} 题`)
      closeImportDialog()
      await loadQuestions()
    } catch (error) {
      if (error !== 'cancel' && error !== 'close') {
        console.error('导入题库失败:', error)
        appMessage.error('导入题库失败')
      }
    } finally {
      importSubmitting.value = false
    }
  }

  async function downloadTemplate(): Promise<void> {
    templateDownloading.value = true
    try {
      const blob = await getQuestionTemplate()
      downloadBlob(blob, 'question_template.csv')
      appMessage.success('题库导入模板已下载')
    } catch (error) {
      console.error('下载题库模板失败:', error)
      appMessage.error('下载题库模板失败')
    } finally {
      templateDownloading.value = false
    }
  }

  const initializeQuestionPage = async (): Promise<void> => {
    await loadKnowledgePoints()
    await loadQuestions()
  }

  onMounted(() => {
    void initializeQuestionPage()
  })

  watch([currentCourseId, routeCourseId], async ([courseId, routeId], [previousCourseId, previousRouteId]) => {
    if (routeId && routeId !== previousRouteId) {
      await courseStore.ensureCourse(routeId)
    }
    if (courseId && courseId !== previousCourseId) {
      await initializeQuestionPage()
    }
    if (!courseId) {
      questionTable.rows.value = []
      knowledgePointOptions.value = []
    }
  })

  watch(() => questionForm.questionType, (nextType, previousType) => {
    if (nextType !== previousType) {
      applyAnswerToQuestionForm(questionForm, resolveQuestionFormAnswerText(questionForm))
      if (!supportsOptions(nextType)) {
        questionForm.optionTextList = ['', '', '', '']
      }
    }
  })

  return {
    addOption,
    closeCreateDialog,
    closeImportDialog,
    confirmImport,
    deleteQuestion,
    difficultyOptions,
    downloadTemplate,
    editQuestion,
    editingQuestionRecord,
    fileList,
    formatAccuracyText,
    formatScoreText,
    getDifficultyTagType,
    getOptionLabel,
    handleImportFile,
    handleQuestionSearch,
    importDialogVisible,
    importFile,
    importPreview,
    importSubmitting,
    isQuestionDialogVisible,
    knowledgePointOptions,
    knowledgePointTreeOptions,
    loadError: questionTable.error,
    loading: questionTable.loading,
    openCreateDialog,
    openImportDialog,
    pagination: questionTable.pagination,
    previewImport,
    questionFilter,
    questionForm,
    questionFormRef,
    questionRecords: questionTable.rows,
    questionRules,
    questionTypeOptions,
    removeOption,
    saveLoading,
    saveQuestion,
    supportsOptions,
    templateDownloading,
    totalQuestionCount
  }
}
