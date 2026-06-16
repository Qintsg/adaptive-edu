/**
 * 教师端题库管理模型单元测试。
 *
 * :Project: adaptive-edu
 * :File: questionListModels.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-16
 */
import { describe, expect, it } from 'vitest'

import {
  applyAnswerToQuestionForm,
  buildDefaultQuestionForm,
  buildKnowledgePointTreeOptions,
  normalizeQuestionImportResponse,
  normalizeQuestionRecord,
  resolveQuestionFormAnswerText
} from '../questionListModels'

describe('views/teacher/questionListModels', () => {
  it('normalizes question full content and quality metrics', () => {
    const record = normalizeQuestionRecord({
      question_id: 12,
      content: '短题干',
      content_full: '完整题干',
      type: 'single_choice',
      difficulty: 'hard',
      score: 2,
      exam_count: 3,
      attempt_count: 10,
      accuracy_rate: 80,
      answer: { answer: 'A' },
      points: [{ point_id: 1, point_name: 'HDFS' }]
    }, {})

    expect(record.contentText).toBe('短题干')
    expect(record.contentFullText).toBe('完整题干')
    expect(record.examCount).toBe(3)
    expect(record.attemptCount).toBe(10)
    expect(record.accuracyRate).toBe(80)
    expect(record.knowledgePointText).toBe('HDFS')
  })

  it('maps multi-choice answer text into structured form state', () => {
    const form = buildDefaultQuestionForm()
    form.questionType = 'multiple_choice'

    applyAnswerToQuestionForm(form, 'A, C')

    expect(form.multipleAnswerList).toEqual(['A', 'C'])
    expect(resolveQuestionFormAnswerText(form)).toBe('AC')
  })

  it('preserves backend multi-choice answer arrays for edit form state', () => {
    const record = normalizeQuestionRecord({
      question_id: 18,
      content: '多选题',
      type: 'multiple_choice',
      answer: { answers: ['A', 'C'] }
    }, {})
    const form = buildDefaultQuestionForm()
    form.questionType = 'multiple_choice'

    applyAnswerToQuestionForm(form, record.answerText)

    expect(record.answerText).toBe('A, C')
    expect(form.multipleAnswerList).toEqual(['A', 'C'])
    expect(resolveQuestionFormAnswerText(form)).toBe('AC')
  })

  it('builds chapter grouped knowledge point tree options', () => {
    const tree = buildKnowledgePointTreeOptions([
      { pointId: '1', pointName: 'MapReduce', chapter: '第二章', parentId: '' },
      { pointId: '2', pointName: 'HDFS', chapter: '第一章', parentId: '' }
    ])

    expect(tree).toHaveLength(2)
    expect(tree[0]).toHaveProperty('children')
  })

  it('normalizes import preview rows and row errors', () => {
    const response = normalizeQuestionImportResponse({
      confirm_required: true,
      preview: {
        row_count: 2,
        valid_count: 1,
        duplicate_count: 1,
        error_count: 1,
        warning_count: 1,
        preview_rows: [
          {
            row_no: 1,
            content: '题干',
            question_type: 'single_choice',
            difficulty: 'easy',
            answer: 'A',
            knowledge_points: ['HDFS'],
            warnings: ['未匹配知识点：HBase'],
            status: 'duplicate',
            duplicate: true
          }
        ],
        row_errors: [
          { row_no: 2, scope: 'question', message: '正确答案不能为空' }
        ],
        can_confirm: false
      }
    })

    expect(response.preview.previewRows[0].typeLabel).toBe('单选题')
    expect(response.preview.previewRows[0].statusLabel).toBe('重复跳过')
    expect(response.preview.rowErrors[0].message).toContain('正确答案')
    expect(response.preview.canConfirm).toBe(false)
    expect(response.preview.warningCount).toBe(1)
    expect(response.preview.previewRows[0].warnings).toEqual(['未匹配知识点：HBase'])
  })
})
