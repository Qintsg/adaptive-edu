/**
 * 学生学习路径视图模型测试。
 *
 * :Project: adaptive-edu
 * :File: learningPathModels.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-14
 */
import { describe, expect, it } from 'vitest'

import type { AgentRunDetail } from '@/api/student/agent'
import {
  buildLearningPathOverview,
  groupLearningPathNodesByStage,
  normalizeLearningPathAgentSuggestion,
  normalizeLearningPathPayload,
  normalizeLearningPathRefreshSummary
} from '../learningPathModels'

describe('learningPathModels', () => {
  it('normalizes path payloads and groups nodes by stage boundary', () => {
    const payload = normalizeLearningPathPayload({
      path_id: 42,
      ai_reason: '已根据课程证据重排路径',
      dynamic: true,
      need_assessment: false,
      next_step_msg: '请先完成初始测评',
      generating: false,
      nodes: [
        {
          node_id: 11,
          order_index: 1,
          title: '课程导学',
          description: '理解课程结构',
          status: 'completed',
          estimated_minutes: 20,
          tasks_count: 2,
          resource_count: 0,
          knowledge_point_id: 'kp-1',
          knowledge_point_name: '导学',
          node_type: 'study',
          is_inserted: true
        },
        {
          node_id: 12,
          order_index: 2,
          title: '阶段测试',
          goal: '检测阶段理解',
          status: 'current',
          estimated_minutes: 30,
          tasks_count: 3,
          node_type: 'test'
        },
        {
          node_id: 13,
          order_index: 3,
          title: '后续强化',
          status: 'locked',
          estimated_minutes: 40,
          tasks_count: 1,
          node_type: 'study'
        }
      ]
    })

    const stageGroups = groupLearningPathNodesByStage(payload.nodes)

    expect(payload.pathId).toBe(42)
    expect(payload.aiReason).toBe('已根据课程证据重排路径')
    expect(payload.dynamic).toBe(true)
    expect(payload.nodes[0]).toMatchObject({
      nodeId: '11',
      timelineStatus: 'completed',
      resourceCount: 2,
      isInserted: true
    })
    expect(payload.nodes[1]).toMatchObject({
      nodeId: '12',
      timelineStatus: 'current',
      nodeTypeText: 'test'
    })
    expect(stageGroups).toHaveLength(2)
    expect(stageGroups[0]).toMatchObject({
      stageId: 'stage-1',
      nodeCount: 2,
      completedCount: 1,
      currentCount: 1
    })
    expect(stageGroups[1]).toMatchObject({
      stageId: 'stage-2',
      nodeCount: 1,
      lockedCount: 1
    })
  })

  it('builds overview and refresh summary with stable counters', () => {
    const payload = normalizeLearningPathPayload({
      nodes: [
        { node_id: 1, order_index: 1, title: 'A', status: 'completed', estimated_minutes: 10, node_type: 'study' },
        { node_id: 2, order_index: 2, title: 'B', status: 'current', estimated_minutes: 20, node_type: 'study' },
        { node_id: 3, order_index: 3, title: 'C', status: 'pending', estimated_minutes: 30, node_type: 'study' }
      ]
    })
    const overview = buildLearningPathOverview(payload.nodes)
    const refreshSummary = normalizeLearningPathRefreshSummary({
      path_id: 99,
      ai_reason: '刷新学习路径',
      dynamic: true,
      preserved_count: 2,
      new_count: 3,
      change_summary: {
        preserved_context: 2,
        removed_count: 1
      },
      nodes: payload.nodes
    })

    expect(overview).toMatchObject({
      totalNodes: 3,
      completedNodes: 1,
      remainingNodes: 2,
      progressPercent: 33,
      estimatedRemainingMinutes: 50
    })
    expect(overview.continueNode?.nodeId).toBe('2')
    expect(overview.allCompleted).toBe(false)
    expect(refreshSummary).toMatchObject({
      pathId: 99,
      preservedCount: 2,
      newCount: 3
    })
    expect(refreshSummary.changeSummary).toEqual({
      preservedContext: 2,
      removedCount: 1
    })
    expect(refreshSummary.nodes).toHaveLength(3)
  })

  it('does not expose pending or locked nodes as the continue shortcut', () => {
    const pendingPayload = normalizeLearningPathPayload({
      nodes: [
        { node_id: 1, order_index: 1, title: '待学习', status: 'pending', estimated_minutes: 10 },
        { node_id: 2, order_index: 2, title: '未解锁', status: 'locked', estimated_minutes: 20 }
      ]
    })
    const completedPayload = normalizeLearningPathPayload({
      nodes: [
        { node_id: 3, order_index: 1, title: '已完成', status: 'completed', estimated_minutes: 10 }
      ]
    })

    expect(buildLearningPathOverview(pendingPayload.nodes).continueNode).toBeNull()
    expect(buildLearningPathOverview(completedPayload.nodes).continueNode?.nodeId).toBe('3')
  })

  it('normalizes agent binding suggestions and summary text', () => {
    const runDetail = {
      run_id: 88,
      run_type: 'learning_package',
      status: 'completed',
      input_text: '为大数据课程生成路径绑定建议',
      profile_snapshot: {},
      agent_trace: [],
      result_payload: {
        warnings: ['候选资源较少，请结合课程上下文确认'],
        resources: [
          {
            resource_id: 501,
            resource_type: 'reading',
            title: '课程讲义',
            content: '',
            evidence: [],
            profile_snapshot: {},
            metadata: {},
            status: 'completed'
          }
        ],
        path_suggestion: {
          path_id: 13,
          candidate_nodes: [{ node_id: 11 }],
          suggested_bindings: [
            {
              resource_id: 501,
              resource_type: 'reading',
              title: '课程讲义',
              reason: '适合补充阶段导学',
              suggested_node_id: 11,
              suggested_node_title: '课程导学'
            }
          ]
        },
        path_binding: {
          path_id: 13,
          bindings: [
            {
              resource_id: 501,
              node_id: 11
            }
          ]
        }
      },
      error_message: '',
      started_at: '2026-06-14T09:00:00+08:00',
      finished_at: '2026-06-14T09:05:00+08:00',
      resources: []
    } satisfies AgentRunDetail

    const suggestion = normalizeLearningPathAgentSuggestion(runDetail)

    expect(suggestion).toMatchObject({
      runId: 88,
      runType: 'learning_package',
      status: 'completed',
      titleText: '为大数据课程生成路径绑定建议',
      applied: true,
      pathId: 13,
      resourceCount: 1,
      bindingCount: 1,
      candidateCount: 1,
      summaryText: '已应用 1 个资源到学习路径。'
    })
    expect(suggestion?.warnings).toEqual(['候选资源较少，请结合课程上下文确认'])
    expect(suggestion?.bindings[0]).toMatchObject({
      resourceId: 501,
      resourceType: 'reading',
      titleText: '课程讲义',
      reasonText: '适合补充阶段导学',
      suggestedNodeId: 11,
      suggestedNodeTitle: '课程导学'
    })
  })
})
