/**
 * 画像与反馈报告模型归一化测试。
 *
 * :Project: adaptive-edu
 * :File: profileFeedbackModels.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-15
 */
import { describe, expect, it } from 'vitest'

import { normalizeProfilePayload } from '../profileModels'
import { normalizeAiFeedbackPayload, normalizeFeedbackHistoryPayload } from '../feedbackReportModels'

describe('student/profile and feedback models', () => {
  it('normalizes profile evidence metadata', () => {
    const profile = normalizeProfilePayload({
      learner_tags: ['实践型'],
      ability_scores: { analysis: 0.8 },
      knowledge_mastery: [{ point_id: 3, point_name: 'HDFS', mastery_rate: 0.42 }],
      profile_summary: '画像摘要',
      suggestion: '先补 HDFS',
      last_update: '2026-06-15T10:00:00+08:00',
      evidence_meta: {
        learning_record_count: 8,
        assessment_dimension_count: 3,
        mastery_count: 1,
        ability_dimension_count: 1,
        generated_at: '2026-06-15T10:00:00+08:00',
        source: 'knowledge_mastery+ability_assessment+learning_history'
      }
    })

    expect(profile.evidenceMeta.learningRecordCount).toBe(8)
    expect(profile.evidenceMeta.assessmentDimensionCount).toBe(3)
    expect(profile.suggestionText).toBe('先补 HDFS')
    expect(profile.lastUpdateText).toBe('2026-06-15T10:00:00+08:00')
  })

  it('normalizes feedback generated time and history list', () => {
    const feedback = normalizeAiFeedbackPayload({
      status: 'completed',
      generated_at: '2026-06-15T11:00:00+08:00',
      recommendations: ['复盘错题'],
      mastery_changes: [{ knowledge_point_id: 9, knowledge_point_name: 'MapReduce', mastery_before: 0.2, mastery_after: 0.5 }]
    })
    const history = normalizeFeedbackHistoryPayload({
      reports: [
        {
          report_id: 7,
          exam_id: 12,
          exam_title: '章节作业',
          status: 'completed',
          score: 82,
          total_score: 100,
          accuracy: 80,
          summary: '表现稳定',
          generated_at: '2026-06-15T11:00:00+08:00',
          action_url: '/student/feedback/12'
        },
        {
          report_id: 8,
          exam_id: 13,
          exam_title: '生成中作业',
          status: 'pending',
          score: 70
        }
      ]
    })

    expect(feedback.generatedAt).toBe('2026-06-15T11:00:00+08:00')
    expect(feedback.masteryChanges[0].knowledgePointId).toBe('9')
    expect(history).toHaveLength(1)
    expect(history[0].examId).toBe('12')
    expect(history[0].summary).toBe('表现稳定')
  })
})
