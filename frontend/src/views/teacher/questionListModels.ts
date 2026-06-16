/**
 * 教师端题库管理数据归一化模型。
 *
 * :Project: adaptive-edu
 * :File: questionListModels.ts
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
type UnknownRecord = Record<string, unknown>

export type QuestionType =
  | 'single_choice'
  | 'multiple_choice'
  | 'true_false'
  | 'fill_blank'
  | 'short_answer'
  | 'code'

export type DifficultyType = 'easy' | 'medium' | 'hard'

export type QuestionDifficultyTagType = 'success' | 'warning' | 'error'

export interface SelectOption<T extends string = string> {
  optionLabel: string
  optionValue: T
}

export interface KnowledgePointOption {
  pointId: string
  pointName: string
  parentId: string
  chapter: string
  children?: KnowledgePointOption[]
}

export interface QuestionRecord {
  questionId: string
  contentText: string
  contentFullText: string
  questionTypeText: string
  typeLabel: string
  difficultyText: string
  difficultyLabel: string
  scoreValue: number | null
  pointIdList: string[]
  knowledgePointText: string
  optionTextList: string[]
  answerText: string
  analysisText: string
  examCount: number
  attemptCount: number
  accuracyRate: number | null
}

export interface QuestionListPayload {
  records: QuestionRecord[]
  totalCount: number
}

export interface QuestionForm {
  questionType: QuestionType
  contentText: string
  optionTextList: string[]
  singleAnswer: string
  multipleAnswerList: string[]
  trueFalseAnswer: string
  textAnswer: string
  analysisText: string
  difficultyText: DifficultyType
  scoreValue: number
  pointIdList: string[]
}

export interface QuestionImportPreviewRow {
  rowNo: number
  content: string
  questionType: string
  typeLabel: string
  difficulty: string
  difficultyLabel: string
  score: number | null
  answer: string
  knowledgePoints: string[]
  matchedKnowledgePoints: string[]
  unmatchedKnowledgePoints: string[]
  warnings: string[]
  duplicate: boolean
  status: string
  statusLabel: string
}

export interface QuestionImportRowError {
  rowNo: number
  scope: string
  message: string
}

export interface QuestionImportPreview {
  sourceName: string
  rowCount: number
  validCount: number
  duplicateCount: number
  errorCount: number
  warningCount: number
  typeSummary: Record<string, number>
  difficultySummary: Record<string, number>
  previewRows: QuestionImportPreviewRow[]
  rowErrors: QuestionImportRowError[]
  canConfirm: boolean
}

export interface QuestionImportResponse {
  preview: QuestionImportPreview
  confirmRequired: boolean
  createdCount: number
  linkedCount: number
  unlinkedCount: number
  skippedDuplicates: number
  unmatchedKnowledgePoints: string[]
}

export const questionTypeOptions: SelectOption<QuestionType>[] = [
  { optionLabel: '单选题', optionValue: 'single_choice' },
  { optionLabel: '多选题', optionValue: 'multiple_choice' },
  { optionLabel: '判断题', optionValue: 'true_false' },
  { optionLabel: '填空题', optionValue: 'fill_blank' },
  { optionLabel: '简答题', optionValue: 'short_answer' },
  { optionLabel: '编程题', optionValue: 'code' }
]

export const difficultyOptions: SelectOption<DifficultyType>[] = [
  { optionLabel: '简单', optionValue: 'easy' },
  { optionLabel: '中等', optionValue: 'medium' },
  { optionLabel: '困难', optionValue: 'hard' }
]

const questionTypeLabelMap: Record<QuestionType, string> = {
  single_choice: '单选题',
  multiple_choice: '多选题',
  true_false: '判断题',
  fill_blank: '填空题',
  short_answer: '简答题',
  code: '编程题'
}

const difficultyLabelMap: Record<DifficultyType, string> = {
  easy: '简单',
  medium: '中等',
  hard: '困难'
}

const isRecord = (rawValue: unknown): rawValue is UnknownRecord => {
  return Boolean(rawValue) && typeof rawValue === 'object' && !Array.isArray(rawValue)
}

const toRecord = (rawValue: unknown): UnknownRecord => isRecord(rawValue) ? rawValue : {}

/**
 * 将未知值收敛为文本。
 *
 * :param rawValue: 待收敛值。
 * :returns: 文本值。
 */
export const normalizeText = (rawValue: unknown): string => {
  if (typeof rawValue === 'string') return rawValue
  if (typeof rawValue === 'number') return String(rawValue)
  return ''
}

const normalizeIdentifier = (rawValue: unknown): string => normalizeText(rawValue).trim()

const normalizeNumber = (rawValue: unknown, fallbackValue = 0): number => {
  const parsedValue = Number(rawValue)
  return Number.isFinite(parsedValue) ? parsedValue : fallbackValue
}

const normalizeListFromPayload = (rawValue: unknown): unknown[] => Array.isArray(rawValue) ? rawValue : []

const isQuestionType = (rawValue: string): rawValue is QuestionType => {
  return ['single_choice', 'multiple_choice', 'true_false', 'fill_blank', 'short_answer', 'code'].includes(rawValue)
}

const isDifficultyType = (rawValue: string): rawValue is DifficultyType => {
  return rawValue === 'easy' || rawValue === 'medium' || rawValue === 'hard'
}

const normalizeQuestionType = (rawValue: unknown): QuestionType | string => normalizeText(rawValue) || 'single_choice'

const normalizeDifficulty = (rawValue: unknown): DifficultyType | string => normalizeText(rawValue) || 'medium'

const resolveQuestionTypeLabel = (questionTypeText: string): string => {
  return isQuestionType(questionTypeText) ? questionTypeLabelMap[questionTypeText] : questionTypeText
}

const resolveDifficultyLabel = (difficultyText: string): string => {
  return isDifficultyType(difficultyText) ? difficultyLabelMap[difficultyText] : difficultyText
}

const normalizeQuestionOptionTextList = (rawValue: unknown): string[] => {
  const optionTextList = normalizeListFromPayload(rawValue)
    .map((rawOption) => {
      if (isRecord(rawOption)) {
        return normalizeText(rawOption.content ?? rawOption.text ?? rawOption.label).trim()
      }
      return normalizeText(rawOption).trim()
    })
    .filter(Boolean)

  return optionTextList.length ? optionTextList : ['', '', '', '']
}

const normalizeQuestionPointIdList = (rawValue: unknown): string[] => {
  return normalizeListFromPayload(rawValue)
    .map((rawPoint) => {
      if (isRecord(rawPoint)) {
        return normalizeIdentifier(rawPoint.point_id ?? rawPoint.id ?? rawPoint.knowledge_point_id)
      }
      return normalizeIdentifier(rawPoint)
    })
    .filter(Boolean)
}

const normalizeQuestionAnswerText = (rawValue: unknown): string => {
  if (isRecord(rawValue)) {
    const rawAnswers = rawValue.answers
    if (Array.isArray(rawAnswers)) {
      return rawAnswers.map(normalizeText).filter(Boolean).join(', ')
    }
    return normalizeText(rawValue.answer ?? rawValue.value)
  }
  return normalizeText(rawValue)
}

const buildDefaultKnowledgePointOption = (): KnowledgePointOption => ({
  pointId: '',
  pointName: '',
  parentId: '',
  chapter: ''
})

const buildDefaultQuestionRecord = (): QuestionRecord => ({
  questionId: '',
  contentText: '',
  contentFullText: '',
  questionTypeText: 'single_choice',
  typeLabel: '单选题',
  difficultyText: 'medium',
  difficultyLabel: '中等',
  scoreValue: null,
  pointIdList: [],
  knowledgePointText: '',
  optionTextList: ['', '', '', ''],
  answerText: '',
  analysisText: '',
  examCount: 0,
  attemptCount: 0,
  accuracyRate: null
})

const normalizeKnowledgePointOption = (rawPoint: unknown): KnowledgePointOption => {
  const point = toRecord(rawPoint)
  return {
    ...buildDefaultKnowledgePointOption(),
    pointId: normalizeIdentifier(point.point_id ?? point.knowledge_point_id ?? point.id),
    pointName: normalizeText(point.point_name ?? point.name) || '未命名知识点',
    parentId: normalizeIdentifier(point.parent_id ?? point.parentId),
    chapter: normalizeText(point.chapter)
  }
}

const extractKnowledgePointNameList = (rawValue: unknown): string[] => {
  return normalizeListFromPayload(rawValue)
    .map((rawPoint) => {
      if (isRecord(rawPoint)) {
        return normalizeText(rawPoint.point_name ?? rawPoint.name).trim()
      }
      return ''
    })
    .filter(Boolean)
}

const resolveKnowledgePointText = (
  pointIdList: string[],
  pointNameById: Record<string, string>,
  rawPoints: unknown
): string => {
  const explicitPointNames = extractKnowledgePointNameList(rawPoints)
  if (explicitPointNames.length) return explicitPointNames.join(', ')

  return pointIdList
    .map((pointId) => pointNameById[pointId] || '')
    .filter(Boolean)
    .join(', ')
}

/**
 * 将后端题目收敛为表格视图模型。
 *
 * :param rawQuestion: 后端题目 payload。
 * :param pointNameById: 知识点 ID 到名称的映射。
 * :returns: 题目记录视图模型。
 */
export const normalizeQuestionRecord = (
  rawQuestion: unknown,
  pointNameById: Record<string, string>
): QuestionRecord => {
  const question = toRecord(rawQuestion)
  const questionTypeText = normalizeQuestionType(question.type ?? question.question_type)
  const difficultyText = normalizeDifficulty(question.difficulty)
  const rawPoints = question.points ?? question.knowledge_points
  const pointIdList = normalizeQuestionPointIdList(rawPoints)

  return {
    ...buildDefaultQuestionRecord(),
    questionId: normalizeIdentifier(question.question_id ?? question.id),
    contentText: normalizeText(question.content),
    contentFullText: normalizeText(question.content_full ?? question.full_content ?? question.content),
    questionTypeText,
    typeLabel: resolveQuestionTypeLabel(questionTypeText),
    difficultyText,
    difficultyLabel: resolveDifficultyLabel(difficultyText),
    scoreValue: question.score === undefined || question.score === null || question.score === ''
      ? null
      : normalizeNumber(question.score, 1),
    pointIdList,
    knowledgePointText: resolveKnowledgePointText(pointIdList, pointNameById, rawPoints),
    optionTextList: normalizeQuestionOptionTextList(question.options),
    answerText: normalizeQuestionAnswerText(question.answer),
    analysisText: normalizeText(question.analysis),
    examCount: normalizeNumber(question.exam_count),
    attemptCount: normalizeNumber(question.attempt_count),
    accuracyRate: question.accuracy_rate === undefined || question.accuracy_rate === null
      ? null
      : normalizeNumber(question.accuracy_rate)
  }
}

export const normalizeQuestionListPayload = (
  rawPayload: unknown,
  pointNameById: Record<string, string>
): QuestionListPayload => {
  const payload = toRecord(rawPayload)
  return {
    records: normalizeListFromPayload(payload.questions)
    .map((rawQuestion) => normalizeQuestionRecord(rawQuestion, pointNameById)),
    totalCount: normalizeNumber(payload.total)
  }
}

export const normalizeKnowledgePointListPayload = (rawPayload: unknown): KnowledgePointOption[] => {
  const payload = toRecord(rawPayload)
  return normalizeListFromPayload(payload.points)
    .map((rawPoint) => normalizeKnowledgePointOption(rawPoint))
}

export const buildDefaultQuestionForm = (): QuestionForm => ({
  questionType: 'single_choice',
  contentText: '',
  optionTextList: ['', '', '', ''],
  singleAnswer: 'A',
  multipleAnswerList: [],
  trueFalseAnswer: 'true',
  textAnswer: '',
  analysisText: '',
  difficultyText: 'medium',
  scoreValue: 1,
  pointIdList: []
})

export const resolveQuestionFormAnswerText = (questionForm: QuestionForm): string => {
  if (questionForm.questionType === 'multiple_choice') {
    return questionForm.multipleAnswerList.join('')
  }
  if (questionForm.questionType === 'true_false') {
    return questionForm.trueFalseAnswer
  }
  if (questionForm.questionType === 'single_choice') {
    return questionForm.singleAnswer
  }
  return questionForm.textAnswer
}

export const applyAnswerToQuestionForm = (questionForm: QuestionForm, answerText: string): void => {
  if (questionForm.questionType === 'multiple_choice') {
    const normalizedAnswerText = answerText.trim()
    const answerTokens = /[,，;；\s]/.test(normalizedAnswerText)
      ? normalizedAnswerText.split(/[,，;；\s]+/)
      : normalizedAnswerText.split('')
    questionForm.multipleAnswerList = answerTokens
      .map(answer => answer.trim().toUpperCase())
      .filter(Boolean)
    return
  }
  if (questionForm.questionType === 'true_false') {
    const normalizedAnswer = answerText.toLowerCase()
    questionForm.trueFalseAnswer = ['false', '错误', '错', '0', 'b'].includes(normalizedAnswer) ? 'false' : 'true'
    return
  }
  if (questionForm.questionType === 'single_choice') {
    questionForm.singleAnswer = answerText.toUpperCase() || 'A'
    return
  }
  questionForm.textAnswer = answerText
}

export const supportsOptions = (questionTypeText: string): boolean => {
  return questionTypeText === 'single_choice' || questionTypeText === 'multiple_choice'
}

export const getOptionLabel = (optionIndex: number): string => String.fromCharCode(65 + optionIndex)

export const getDifficultyTagType = (difficultyText: string): QuestionDifficultyTagType => {
  if (difficultyText === 'hard') return 'error'
  if (difficultyText === 'medium') return 'warning'
  return 'success'
}

export const formatScoreText = (scoreValue: number | null): string => {
  return typeof scoreValue === 'number' && Number.isFinite(scoreValue)
    ? String(scoreValue)
    : '—'
}

export const formatAccuracyText = (accuracyRate: number | null): string => {
  return typeof accuracyRate === 'number' && Number.isFinite(accuracyRate)
    ? `${accuracyRate}%`
    : '暂无'
}

export const buildKnowledgePointTreeOptions = (
  points: KnowledgePointOption[]
): Array<Record<string, unknown>> => {
  const groupedByChapter = new Map<string, KnowledgePointOption[]>()
  points.forEach((point) => {
    const chapterName = point.chapter || '未分类'
    groupedByChapter.set(chapterName, [...(groupedByChapter.get(chapterName) ?? []), point])
  })
  return Array.from(groupedByChapter.entries()).map(([chapterName, chapterPoints]) => ({
    label: chapterName,
    key: `chapter:${chapterName}`,
    disabled: true,
    children: chapterPoints.map(point => ({
      label: point.pointName,
      key: point.pointId
    }))
  }))
}

export const normalizeQuestionImportResponse = (rawPayload: unknown): QuestionImportResponse => {
  const payload = toRecord(rawPayload)
  const preview = normalizeQuestionImportPreview(payload.preview)
  return {
    preview,
    confirmRequired: payload.confirm_required === undefined
      ? true
      : Boolean(payload.confirm_required),
    createdCount: normalizeNumber(payload.created_count),
    linkedCount: normalizeNumber(payload.linked_count),
    unlinkedCount: normalizeNumber(payload.unlinked_count),
    skippedDuplicates: normalizeNumber(payload.skipped_duplicates),
    unmatchedKnowledgePoints: normalizeListFromPayload(payload.unmatched_knowledge_points).map(normalizeText).filter(Boolean)
  }
}

const normalizeQuestionImportPreview = (rawPayload: unknown): QuestionImportPreview => {
  const payload = toRecord(rawPayload)
  return {
    sourceName: normalizeText(payload.source_name),
    rowCount: normalizeNumber(payload.row_count),
    validCount: normalizeNumber(payload.valid_count),
    duplicateCount: normalizeNumber(payload.duplicate_count),
    errorCount: normalizeNumber(payload.error_count),
    warningCount: normalizeNumber(payload.warning_count),
    typeSummary: normalizeCountMap(payload.type_summary),
    difficultySummary: normalizeCountMap(payload.difficulty_summary),
    previewRows: normalizeListFromPayload(payload.preview_rows).map(normalizeQuestionImportPreviewRow),
    rowErrors: normalizeListFromPayload(payload.row_errors).map(normalizeQuestionImportRowError),
    canConfirm: payload.can_confirm === undefined ? true : Boolean(payload.can_confirm)
  }
}

const normalizeQuestionImportPreviewRow = (rawRow: unknown): QuestionImportPreviewRow => {
  const row = toRecord(rawRow)
  const questionType = normalizeText(row.question_type)
  const difficulty = normalizeText(row.difficulty)
  const status = normalizeText(row.status) || 'ready'
  return {
    rowNo: normalizeNumber(row.row_no),
    content: normalizeText(row.content),
    questionType,
    typeLabel: resolveQuestionTypeLabel(questionType),
    difficulty,
    difficultyLabel: resolveDifficultyLabel(difficulty),
    score: row.score === undefined || row.score === null ? null : normalizeNumber(row.score),
    answer: normalizeText(row.answer),
    knowledgePoints: normalizeListFromPayload(row.knowledge_points).map(normalizeText).filter(Boolean),
    matchedKnowledgePoints: normalizeListFromPayload(row.matched_knowledge_points).map(normalizeText).filter(Boolean),
    unmatchedKnowledgePoints: normalizeListFromPayload(row.unmatched_knowledge_points).map(normalizeText).filter(Boolean),
    warnings: normalizeListFromPayload(row.warnings).map(normalizeText).filter(Boolean),
    duplicate: Boolean(row.duplicate),
    status,
    statusLabel: resolveImportRowStatusLabel(status)
  }
}

const normalizeQuestionImportRowError = (rawError: unknown): QuestionImportRowError => {
  const error = toRecord(rawError)
  return {
    rowNo: normalizeNumber(error.row_no),
    scope: normalizeText(error.scope) || 'question',
    message: normalizeText(error.message)
  }
}

const normalizeCountMap = (rawValue: unknown): Record<string, number> => {
  const payload = toRecord(rawValue)
  return Object.fromEntries(
    Object.entries(payload).map(([key, value]) => [key, normalizeNumber(value)])
  )
}

const resolveImportRowStatusLabel = (status: string): string => {
  if (status === 'duplicate') return '重复跳过'
  if (status === 'error') return '需修正'
  return '可导入'
}
