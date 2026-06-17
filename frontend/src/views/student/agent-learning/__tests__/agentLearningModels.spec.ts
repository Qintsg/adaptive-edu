/**
 * Agent 学习页模型工具单元测试。
 *
 * :Project: adaptive-edu
 * :File: agentLearningModels.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-14
 */
import { describe, expect, it } from 'vitest'

import {
  formatAgentDuration,
  formatAgentQualityScore,
  getAgentEvidenceJumpText,
  getAgentProfileFieldPrompt,
  getAgentProfileFieldText,
  normalizeAgentEffectSummary,
  normalizeAgentLearningEvidenceList,
  normalizeAgentLearningResourceQualityReports
} from '../agentLearningModels'

describe('views/student/agent-learning/agentLearningModels', () => {
  it('normalizes quality reports and keeps warning-only checks visible', () => {
    const reports = normalizeAgentLearningResourceQualityReports([
      {
        resource_id: 8,
        resource_type: 'quiz',
        title: 'Spark SQL 练习',
        status: 'warning',
        score: 0.92,
        checks: [
          { name: 'evidence', passed: false, message: '缺少证据', warning_only: true }
        ],
        warnings: ['缺少证据'],
        errors: []
      },
      { title: '没有 ID 的坏数据' }
    ])

    expect(reports).toHaveLength(1)
    expect(reports[0]).toMatchObject({
      resource_id: 8,
      resource_type: 'quiz',
      score: 0.92,
      warnings: ['缺少证据']
    })
    expect(reports[0].checks[0].warning_only).toBe(true)
    expect(formatAgentQualityScore(reports[0].score)).toBe('92%')
  })

  it('normalizes effect summary and filters invalid affected knowledge points', () => {
    const summary = normalizeAgentEffectSummary({
      resource_count: 4,
      feedback_count: 2,
      completed_count: 1,
      completion_rate: 0.25,
      average_rating: 4.5,
      useful_count: 1,
      recent_feedback: [
        {
          feedback_id: 3,
          resource_id: 9,
          resource_title: 'HDFS 讲解',
          completed: true,
          rating: 5,
          usefulness: 'useful',
          difficulty: 'moderate',
          feedback: '清楚',
          time_spent_seconds: 600,
          created_at: '2026-06-14T10:00:00+08:00'
        }
      ],
      update_summary: {
        affected_knowledge_points: [
          { knowledge_point_id: 6, knowledge_point_name: 'HDFS', current_mastery: 0.66 },
          { knowledge_point_name: '没有 ID' }
        ],
        profile_update: '画像已更新',
        path_update: '路径已更新'
      }
    })

    expect(summary.resource_count).toBe(4)
    expect(summary.recent_feedback[0].resource_title).toBe('HDFS 讲解')
    expect(summary.update_summary.affected_knowledge_points).toEqual([
      { knowledge_point_id: 6, knowledge_point_name: 'HDFS', current_mastery: 0.66 }
    ])
    expect(formatAgentDuration(summary.recent_feedback[0].time_spent_seconds)).toBe('10 分钟')
  })

  it('normalizes evidence and maps profile prompts', () => {
    const evidence = normalizeAgentLearningEvidenceList([
      {
        source_type: 'knowledge_point',
        id: 11,
        title: 'MapReduce',
        summary: '分布式计算模型'
      },
      {
        source_type: 'resource',
        id: 12,
        title: '课程讲义',
        resource_type: 'document'
      }
    ])

    expect(evidence[0].id).toBe(11)
    expect(evidence[1].sourceType).toBe('course_resource')
    expect(evidence[1].resourceType).toBe('document')
    expect(getAgentEvidenceJumpText(evidence[0].sourceType)).toBe('去知识图谱')
    expect(getAgentProfileFieldText('available_time')).toBe('可用时间')
    expect(getAgentProfileFieldPrompt('available_time')).toContain('学习时间')
  })
})
