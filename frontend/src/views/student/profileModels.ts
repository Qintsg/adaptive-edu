/**
 * 学生画像视图模型归一化工具。
 *
 * :Project: adaptive-edu
 * :File: profileModels.ts
 * :Author: Qintsg
 * :Date: 2026-06-15
 */

type UnknownRecord = Record<string, unknown>

export interface AbilityEntryModel {
  abilityName: string
  scoreValue: number
}

export interface MasteryEntryModel {
  pointId: string
  pointName: string
  masteryPercent: number
}

export interface ProfileEvidenceMetaModel {
  learningRecordCount: number
  assessmentDimensionCount: number
  masteryCount: number
  abilityDimensionCount: number
  generatedAt: string
  source: string
}

export interface ProfileSnapshotModel {
  learnerTagList: string[]
  abilityEntries: AbilityEntryModel[]
  masteryEntries: MasteryEntryModel[]
  summaryText: string
  weaknessText: string
  strengthText: string
  suggestionText: string
  lastUpdateText: string
  evidenceMeta: ProfileEvidenceMetaModel
}

function normalizeObjectFromUnknown(rawValue: unknown): UnknownRecord {
  return rawValue && typeof rawValue === 'object' && !Array.isArray(rawValue) ? rawValue as UnknownRecord : {}
}

export const normalizeText = (rawValue: unknown): string => {
  if (typeof rawValue === 'string') return rawValue
  if (typeof rawValue === 'number') return String(rawValue)
  return ''
}

export const normalizeNumber = (rawValue: unknown, fallbackValue = 0): number => {
  const parsedValue = Number(rawValue)
  return Number.isFinite(parsedValue) ? parsedValue : fallbackValue
}

const normalizeBoolean = (rawValue: unknown, fallbackValue = false): boolean => {
  if (typeof rawValue === 'boolean') return rawValue
  if (typeof rawValue === 'number') return rawValue !== 0
  if (typeof rawValue === 'string') {
    if (rawValue === 'true' || rawValue === '1') return true
    if (rawValue === 'false' || rawValue === '0') return false
  }
  return fallbackValue
}

const normalizeListFromPayload = (rawValue: unknown): unknown[] => Array.isArray(rawValue) ? rawValue : []

const normalizeObjectFromPayload = normalizeObjectFromUnknown

const normalizeTextList = (rawValue: unknown): string[] => {
  if (Array.isArray(rawValue)) {
    return rawValue
      .map((item) => normalizeText(item).trim())
      .filter(Boolean)
  }

  const singleText = normalizeText(rawValue).trim()
  return singleText ? [singleText] : []
}

const normalizePercentageValue = (rawValue: unknown): number => {
  const parsedValue = normalizeNumber(rawValue)
  const percentageValue = parsedValue <= 1 ? parsedValue * 100 : parsedValue
  return Math.max(0, Math.min(100, Math.round(percentageValue)))
}

export const buildDefaultProfileSnapshot = (): ProfileSnapshotModel => ({
  learnerTagList: [],
  abilityEntries: [],
  masteryEntries: [],
  summaryText: '',
  weaknessText: '',
  strengthText: '',
  suggestionText: '',
  lastUpdateText: '',
  evidenceMeta: {
    learningRecordCount: 0,
    assessmentDimensionCount: 0,
    masteryCount: 0,
    abilityDimensionCount: 0,
    generatedAt: '',
    source: ''
  }
})

const normalizeProfileEvidenceMeta = (rawValue: unknown): ProfileEvidenceMetaModel => {
  const payload = normalizeObjectFromPayload(rawValue)
  const assessmentDimensionCount = normalizeNumber(
    payload.assessment_dimension_count ?? payload.assessment_count
  )
  return {
    learningRecordCount: normalizeNumber(payload.learning_record_count),
    assessmentDimensionCount,
    masteryCount: normalizeNumber(payload.mastery_count),
    abilityDimensionCount: normalizeNumber(payload.ability_dimension_count),
    generatedAt: normalizeText(payload.generated_at),
    source: normalizeText(payload.source)
  }
}

const getAbilityName = (key: string): string => {
  const names = {
    '言语理解': '言语理解',
    '工作记忆': '工作记忆',
    '知觉推理': '知觉推理',
    '处理速度': '处理速度',
    logical_reasoning: '逻辑推理',
    memory: '记忆能力',
    analysis: '分析能力',
    innovation: '创新能力',
    comprehension: '理解能力',
    application: '应用能力'
  } as Record<string, string>
  return names[key] || key
}

const normalizeAbilityEntry = (rawKey: string, rawValue: unknown): AbilityEntryModel => ({
  abilityName: getAbilityName(normalizeText(rawKey) || '综合能力'),
  scoreValue: normalizePercentageValue(rawValue)
})

const normalizeKnowledgeMasteryEntry = (rawItem: unknown): MasteryEntryModel => {
  const item = normalizeObjectFromPayload(rawItem)
  return {
    pointId: normalizeText(item.point_id),
    pointName: normalizeText(item.point_name ?? item.name) || '未命名知识点',
    masteryPercent: normalizePercentageValue(item.mastery_rate)
  }
}

export const normalizeProfilePayload = (rawPayload: unknown): ProfileSnapshotModel => {
  const payload = normalizeObjectFromPayload(rawPayload)
  const abilityScoreMap = normalizeObjectFromPayload(payload.ability_scores)
  const strengthText = normalizeTextList(payload.strength).join('；')
  const weaknessText = normalizeTextList(payload.weakness).join('；')

  return {
    ...buildDefaultProfileSnapshot(),
    learnerTagList: normalizeTextList(payload.learner_tags),
    abilityEntries: Object.entries(abilityScoreMap)
      .filter(([, rawScore]) => rawScore != null)
      .map(([abilityKey, rawScore]) => normalizeAbilityEntry(abilityKey, rawScore)),
    masteryEntries: normalizeListFromPayload(payload.knowledge_mastery)
      .map((rawItem) => normalizeKnowledgeMasteryEntry(rawItem)),
    summaryText: normalizeText(payload.profile_summary),
    weaknessText,
    strengthText,
    suggestionText: normalizeText(payload.suggestion),
    lastUpdateText: normalizeText(payload.last_update),
    evidenceMeta: normalizeProfileEvidenceMeta(payload.evidence_meta)
  }
}

export const normalizeProfileSuggestionList = (rawPayload: unknown): string[] => {
  const payload = normalizeObjectFromPayload(rawPayload)
  const mergedSuggestions = [
    ...normalizeTextList(payload.suggestion),
    ...normalizeTextList(payload.recommendations),
    ...normalizeTextList(payload.suggestions)
  ]

  return [...new Set(mergedSuggestions)]
}

export const normalizeAssessmentReadyState = (rawPayload: unknown, activeCourseId: unknown): { ready: boolean } => {
  const payload = normalizeObjectFromPayload(rawPayload)
  const normalizedCourseId = normalizeNumber(activeCourseId, 0)
  const courseStatusList = normalizeListFromPayload(payload.courses)
  const activeCourseStatus = courseStatusList.find((courseStatus) => {
    return normalizeNumber(normalizeObjectFromPayload(courseStatus).course_id, 0) === normalizedCourseId
  })
  const activeCourseStatusPayload = normalizeObjectFromPayload(activeCourseStatus)

  const abilityDone = normalizeBoolean(payload.ability_done ?? payload.ability_completed)
  const courseKnowledgeDone = activeCourseStatus
    ? normalizeBoolean(activeCourseStatusPayload.knowledge_done ?? activeCourseStatusPayload.knowledge_completed)
    : normalizeBoolean(payload.knowledge_done ?? payload.knowledge_completed)

  return { ready: abilityDone && courseKnowledgeDone }
}

export const getProgressColor = (scoreValue: number): string => {
  if (scoreValue >= 80) return '#22a06b'
  if (scoreValue >= 60) return '#6d927d'
  if (scoreValue >= 40) return '#dd8f1d'
  return '#d45050'
}

export const wrapAxisLabel = (label: unknown): string => {
  const text = String(label || '')
  if (text.length <= 10) return text
  const segments: string[] = []
  for (let index = 0; index < text.length; index += 10) {
    segments.push(text.slice(index, index + 10))
  }
  return segments.join('\n')
}
