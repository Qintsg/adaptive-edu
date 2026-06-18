/**
 * 考试作答模型测试。
 *
 * :Project: adaptive-edu
 * :File: examTakingModels.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-14
 */
import {
  buildDraftPayloadFromServer,
  buildExamAnswersDict,
  buildSubmitConfirmMessage,
  normalizeExamDetail,
  normalizeServerDraft
} from '../examTakingModels'

describe('student/examTakingModels', () => {
  it('maps server draft answers back to the current question order', () => {
    const detail = normalizeExamDetail({
      exam_id: 7,
      title: '单元作业',
      questions: [
        { question_id: 11, content: '一题', type: 'single_choice', options: [{ label: 'A', content: 'A' }] },
        { question_id: 12, content: '二题', type: 'multiple_choice', options: [{ label: 'A', content: 'A' }] },
        { question_id: 13, content: '三题', type: 'short_answer' }
      ]
    }, '7')
    const serverDraft = normalizeServerDraft({
      has_draft: true,
      answers: {
        12: ['A'],
        11: 'A'
      },
      saved_at: '2026-06-14T10:00:00+08:00'
    })

    const draftPayload = buildDraftPayloadFromServer(detail.questions, serverDraft)

    expect(draftPayload?.answers).toEqual(['A', ['A'], ''])
    expect(draftPayload?.currentIndex).toBe(2)
  })

  it('preserves boolean false answers from server drafts', () => {
    const detail = normalizeExamDetail({
      questions: [
        { question_id: 'q1', content: '判断题', type: 'true_false', options: [] }
      ]
    })
    const serverDraft = normalizeServerDraft({
      has_draft: true,
      answers: { q1: false }
    })

    const draftPayload = buildDraftPayloadFromServer(detail.questions, serverDraft)

    expect(serverDraft.answers.q1).toBe(false)
    expect(draftPayload?.answers).toEqual([false])
    expect(draftPayload?.currentIndex).toBe(0)
  })

  it('builds submit payload with only filled answers', () => {
    const detail = normalizeExamDetail({
      questions: [
        { question_id: 'q1', content: '一题', type: 'single_choice', options: [] },
        { question_id: 'q2', content: '二题', type: 'multiple_choice', options: [] },
        { question_id: 'q3', content: '三题', type: 'short_answer', options: [] }
      ]
    })

    expect(buildExamAnswersDict(detail.questions, ['A', [], '  '])).toEqual({
      q1: 'A'
    })
  })

  it('includes an unanswered question list in submit confirmation', () => {
    const message = buildSubmitConfirmMessage(5, 3, [1, 4])

    expect(message).toContain('还有 2 道题未作答')
    expect(message).toContain('第 2 题、第 5 题')
  })
})
