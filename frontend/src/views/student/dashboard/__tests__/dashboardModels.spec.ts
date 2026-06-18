/**
 * 学生仪表盘视图模型测试。
 *
 * :Project: adaptive-edu
 * :File: dashboardModels.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-13
 */
import { describe, expect, it } from 'vitest'

import {
  getNodeStatusText,
  normalizeDashboardOverview,
  normalizeDashboardStatus
} from '../dashboardModels'

describe('dashboardModels', () => {
  it('normalizes action-oriented dashboard overview payload', () => {
    const overview = normalizeDashboardOverview({
      progress: 0.375,
      study_time: 95,
      completed_nodes: 3,
      total_nodes: 8,
      mastered_points: 4,
      continue_node: {
        node_id: 12,
        title: 'MapReduce 输入输出',
        knowledge_point_name: 'MapReduce',
        node_type: 'study',
        status: 'active',
        estimated_minutes: 25,
        task_url: '/student/task/12',
        reason: '正在学习的节点'
      },
      todo: [
        {
          kind: 'exam',
          id: 7,
          title: '章节测验',
          description: '未提交的课程作业或测验。',
          deadline: '2026-06-14T10:00:00+08:00',
          action_url: '/student/exam/7',
          priority: 40
        }
      ],
      weak_points: [
        {
          point_id: 5,
          name: 'Shuffle',
          mastery_rate: 0.26,
          chapter: '第二章',
          action_url: '/student/knowledge-map?point_id=5'
        }
      ],
      recent_mastery: [
        { name: 'HDFS', mastery_rate: 0.8 },
        { name: 'Shuffle', mastery_rate: 0.26 }
      ],
      recent_activity: [
        { date: '2026-06-07', total: 0, node_updates: 0, exam_submissions: 0 },
        { date: '2026-06-08', total: 2, node_updates: 1, exam_submissions: 1 }
      ],
      latest_feedback: {
        report_id: 9,
        exam_id: 7,
        status: 'completed',
        summary: '继续巩固 Shuffle',
        generated_at: '2026-06-08T10:00:00+08:00',
        action_url: '/student/feedback/7'
      },
      agent_run: {
        run_id: 11,
        run_type: 'learning_package',
        status: 'running',
        title: '个性化学习包',
        updated_at: '2026-06-08T11:00:00+08:00',
        action_url: '/student/agent-learning'
      }
    })

    expect(overview.progressPercent).toBe(38)
    expect(overview.studyHours).toBe(2)
    expect(overview.continueNode?.id).toBe(12)
    expect(overview.continueNode?.status).toBe('current')
    expect(overview.todos[0].title).toBe('章节测验')
    expect(overview.weakPoints[0].masteryPercent).toBe(26)
    expect(overview.activity[1].intensity).toBe(100)
    expect(overview.radarData).toHaveLength(2)
    expect(overview.feedback?.summary).toContain('Shuffle')
    expect(overview.agentRun?.status).toBe('running')
  })

  it('maps node status to readable labels', () => {
    expect(normalizeDashboardStatus('active')).toBe('current')
    expect(normalizeDashboardStatus('locked')).toBe('locked')
    expect(getNodeStatusText('failed')).toBe('需复习')
  })
})
