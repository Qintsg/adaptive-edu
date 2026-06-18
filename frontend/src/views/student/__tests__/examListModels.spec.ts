/**
 * 作业列表模型测试。
 *
 * :Project: adaptive-edu
 * :File: examListModels.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-14
 */
import { groupExamSummaries, normalizeExamSummary } from '../exam-list/examListModels'

const NOW = Date.parse('2026-06-14T12:00:00+08:00')

describe('student/examListModels', () => {
  it('marks active drafts as continuable work', () => {
    const exam = normalizeExamSummary({
      exam_id: 1,
      title: '草稿作业',
      duration: 45,
      total_score: 100,
      end_time: '2026-06-14T18:00:00+08:00',
      submitted: false,
      has_draft: true,
      draft_answer_count: 3,
      draft_saved_at: '2026-06-14T11:30:00+08:00'
    }, NOW)

    expect(exam.availability).toBe('active')
    expect(exam.statusText).toBe('草稿中')
    expect(exam.actionText).toBe('继续作业')
    expect(exam.draftAnswerCount).toBe(3)
  })

  it('separates upcoming, closed and completed exams', () => {
    const items = [
      normalizeExamSummary({ exam_id: 1, title: '未开始', start_time: '2026-06-15T08:00:00+08:00' }, NOW),
      normalizeExamSummary({ exam_id: 2, title: '已截止', end_time: '2026-06-13T08:00:00+08:00' }, NOW),
      normalizeExamSummary({ exam_id: 3, title: '已完成', submitted: true, score: 80, passed: true }, NOW)
    ]

    const groups = groupExamSummaries(items)

    expect(groups.find(group => group.key === 'upcoming')?.items).toHaveLength(1)
    expect(groups.find(group => group.key === 'closed')?.items).toHaveLength(1)
    expect(groups.find(group => group.key === 'completed')?.items[0].scoreText).toBe('80 / 0')
  })
})
