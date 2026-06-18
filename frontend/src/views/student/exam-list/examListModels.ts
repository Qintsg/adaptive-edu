/**
 * 学生端作业列表模型。
 *
 * :Project: adaptive-edu
 * :File: examListModels.ts
 * :Author: Qintsg
 * :Date: 2026-06-14
 */
import { asRecord, normalizeNumber, normalizeText } from '../studentViewUtils'

export type ExamAvailability = 'active' | 'upcoming' | 'closed' | 'completed'
export type ExamTagType = 'default' | 'info' | 'success' | 'warning' | 'error'

export interface ExamSummaryModel {
  examId: string
  titleText: string
  durationMinutes: number
  totalScore: number
  startTime: string
  endTime: string
  submittedAt: string
  deadlineText: string
  scoreText: string
  statusText: string
  statusType: ExamTagType
  actionText: string
  actionDisabled: boolean
  availability: ExamAvailability
  isSubmitted: boolean
  score: number | null
  passed: boolean | null
  hasDraft: boolean
  draftAnswerCount: number
  draftSavedText: string
}

export interface ExamGroupModel {
  key: ExamAvailability
  label: string
  emptyText: string
  items: ExamSummaryModel[]
}

const GROUP_ORDER: ExamAvailability[] = ['active', 'upcoming', 'closed', 'completed']
const GROUP_META: Record<ExamAvailability, Pick<ExamGroupModel, 'label' | 'emptyText'>> = {
  active: {
    label: '进行中',
    emptyText: '暂无可参加的作业'
  },
  upcoming: {
    label: '未开始',
    emptyText: '暂无未开始的作业'
  },
  closed: {
    label: '已截止',
    emptyText: '暂无已截止未完成的作业'
  },
  completed: {
    label: '已完成',
    emptyText: '暂无已完成的作业'
  }
}

/**
 * 解析后端时间字段。
 *
 * :param value: 时间字段。
 * :returns: 时间戳；无效时返回 null。
 */
function parseTime(value: unknown): number | null {
  const text = normalizeText(value)
  if (!text) return null
  const timestamp = Date.parse(text)
  return Number.isNaN(timestamp) ? null : timestamp
}

/**
 * 格式化日期时间。
 *
 * :param value: 时间字段。
 * :returns: 中文日期时间。
 */
function formatDateTime(value: unknown): string {
  const timestamp = parseTime(value)
  return timestamp === null ? '-' : new Date(timestamp).toLocaleString('zh-CN')
}

/**
 * 生成截止时间文案。
 *
 * :param endTime: 截止时间。
 * :param now: 当前时间戳。
 * :returns: 截止时间状态文本。
 */
function buildDeadlineText(endTime: string, now: number): string {
  const endTimestamp = parseTime(endTime)
  if (endTimestamp === null) return '无截止日期'
  const diffSeconds = Math.round((endTimestamp - now) / 1000)
  if (diffSeconds <= 0) return `已于 ${formatDateTime(endTime)} 截止`
  const diffHours = Math.floor(diffSeconds / 3600)
  if (diffHours >= 24) return `${Math.floor(diffHours / 24)} 天后截止`
  if (diffHours >= 1) return `${diffHours} 小时后截止`
  return `${Math.max(1, Math.floor(diffSeconds / 60))} 分钟后截止`
}

/**
 * 判断作业状态。
 *
 * :param submitted: 是否已提交。
 * :param startTime: 开始时间。
 * :param endTime: 截止时间。
 * :param now: 当前时间戳。
 * :returns: 列表分组状态。
 */
function resolveAvailability(
  submitted: boolean,
  startTime: string,
  endTime: string,
  now: number
): ExamAvailability {
  if (submitted) return 'completed'
  const startTimestamp = parseTime(startTime)
  const endTimestamp = parseTime(endTime)
  if (startTimestamp !== null && startTimestamp > now) return 'upcoming'
  if (endTimestamp !== null && endTimestamp < now) return 'closed'
  return 'active'
}

/**
 * 规范化学生端作业摘要。
 *
 * :param exam: 后端作业摘要。
 * :param now: 当前时间戳，测试可注入。
 * :returns: 页面作业模型。
 */
export function normalizeExamSummary(exam: unknown, now = Date.now()): ExamSummaryModel {
  const examPayload = asRecord(exam)
  const examId = normalizeText(examPayload.exam_id ?? examPayload.id)
  const startTime = normalizeText(examPayload.start_time)
  const endTime = normalizeText(examPayload.end_time)
  const submittedAt = normalizeText(examPayload.submitted_at)
  const isSubmitted = examPayload.submitted === true
  const availability = resolveAvailability(isSubmitted, startTime, endTime, now)
  const score = isSubmitted ? normalizeNumber(examPayload.score) : null
  const passed = isSubmitted ? examPayload.passed === true : null
  const hasDraft = examPayload.has_draft === true || examPayload.hasDraft === true
  const draftAnswerCount = normalizeNumber(examPayload.draft_answer_count ?? examPayload.draftAnswerCount, 0)
  const statusMap: Record<ExamAvailability, { text: string; type: ExamTagType; action: string; disabled: boolean }> = {
    active: {
      text: hasDraft ? '草稿中' : '可作答',
      type: hasDraft ? 'warning' : 'success',
      action: hasDraft ? '继续作业' : '开始作业',
      disabled: false
    },
    upcoming: {
      text: '未开始',
      type: 'info',
      action: '未开始',
      disabled: true
    },
    closed: {
      text: '已截止',
      type: 'error',
      action: '已截止',
      disabled: true
    },
    completed: {
      text: passed === false ? '未通过' : '已完成',
      type: passed === false ? 'error' : 'success',
      action: '查看报告',
      disabled: false
    }
  }
  const status = statusMap[availability]
  return {
    examId,
    titleText: normalizeText(examPayload.title) || '未命名作业',
    durationMinutes: Math.max(normalizeNumber(examPayload.duration, 60), 1),
    totalScore: normalizeNumber(examPayload.total_score),
    startTime,
    endTime,
    submittedAt,
    deadlineText: buildDeadlineText(endTime, now),
    scoreText: score === null ? '-' : `${score} / ${normalizeNumber(examPayload.total_score)}`,
    statusText: status.text,
    statusType: status.type,
    actionText: status.action,
    actionDisabled: status.disabled,
    availability,
    isSubmitted,
    score,
    passed,
    hasDraft,
    draftAnswerCount,
    draftSavedText: formatDateTime(examPayload.draft_saved_at ?? examPayload.draftSavedAt)
  }
}

/**
 * 作业列表排序。
 *
 * :param items: 作业列表。
 * :returns: 排序后的列表。
 */
export function sortExamSummaries(items: ExamSummaryModel[]): ExamSummaryModel[] {
  return [...items].sort((left, right) => {
    const leftTime = left.availability === 'completed'
      ? parseTime(left.submittedAt) ?? 0
      : parseTime(left.endTime) ?? Number.MAX_SAFE_INTEGER
    const rightTime = right.availability === 'completed'
      ? parseTime(right.submittedAt) ?? 0
      : parseTime(right.endTime) ?? Number.MAX_SAFE_INTEGER
    const timeDiff = left.availability === 'completed'
      ? rightTime - leftTime
      : leftTime - rightTime
    return timeDiff || left.titleText.localeCompare(right.titleText, 'zh-CN')
  })
}

/**
 * 按学生视角状态分组作业。
 *
 * :param items: 作业列表。
 * :returns: 固定顺序分组。
 */
export function groupExamSummaries(items: ExamSummaryModel[]): ExamGroupModel[] {
  return GROUP_ORDER.map((key) => ({
    key,
    label: GROUP_META[key].label,
    emptyText: GROUP_META[key].emptyText,
    items: sortExamSummaries(items.filter(item => item.availability === key))
  }))
}
