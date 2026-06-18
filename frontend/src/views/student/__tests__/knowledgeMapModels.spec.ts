/**
 * 学生知识图谱视图模型测试。
 *
 * :Project: adaptive-edu
 * :File: knowledgeMapModels.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-13
 */
import { describe, expect, it } from 'vitest'

import {
  applyMasteryToKnowledgeNodes,
  buildKnowledgeTree,
  normalizeKnowledgeMapPayload,
  normalizeMasteryPayload,
  normalizePointDetail
} from '../knowledgeMapModels'

describe('knowledgeMapModels', () => {
  it('normalizes map payload and overlays latest mastery', () => {
    const graph = normalizeKnowledgeMapPayload({
      nodes: [
        {
          point_id: 1,
          point_name: 'MapReduce',
          mastery_rate: 25,
          chapter: '第二章',
          description: '分布式计算模型'
        },
        {
          point_id: 2,
          point_name: 'Shuffle',
          mastery_rate: 0.74,
          chapter: '第二章'
        }
      ],
      edges: [
        { source: 1, target: 2, relation_type: 'prerequisite' }
      ]
    })
    const mastery = normalizeMasteryPayload({
      data: {
        mastery: [
          { point_id: 1, mastery_rate: 0.86, updated_at: '2026-06-13T10:00:00+08:00' }
        ]
      }
    })

    const nodes = applyMasteryToKnowledgeNodes(graph.nodes, mastery)

    expect(nodes[0]).toMatchObject({
      pointId: '1',
      pointName: 'MapReduce',
      masteryRate: 0.86,
      chapterText: '第二章'
    })
    expect(nodes[1].masteryRate).toBe(0.74)
    expect(graph.edges[0]).toMatchObject({
      sourceNodeId: '1',
      targetNodeId: '2',
      relationTypeText: 'prerequisite'
    })
  })

  it('builds chapter tree with average mastery percentages', () => {
    const graph = normalizeKnowledgeMapPayload({
      nodes: [
        { point_id: 1, point_name: 'HDFS', mastery_rate: 0.8, chapter: '第一章' },
        { point_id: 2, point_name: 'MapReduce', mastery_rate: 0.4, chapter: '第一章' }
      ]
    })

    const tree = buildKnowledgeTree(graph.nodes)

    expect(tree).toHaveLength(1)
    expect(tree[0].masteryPercent).toBe(60)
    expect(tree[0].children.map((node) => node.labelText)).toEqual(['HDFS', 'MapReduce'])
  })

  it('normalizes enhanced point detail for the drawer', () => {
    const detail = normalizePointDetail({
      point_id: 9,
      point_name: '分区器',
      mastery_rate: 0.52,
      tags: 'MapReduce, 性能',
      resources: [
        {
          resource_id: 3,
          title: '分区器讲义',
          type: 'document',
          url: '/media/partitioner.pdf',
          duration_display: '05:00'
        }
      ],
      resource_count: 1,
      question_count: 6,
      recent_practice: {
        answered_at: '2026-06-12T09:30:00+08:00',
        is_correct: false
      },
      graph_rag_summary: '该知识点依赖键值对分组。',
      graph_rag_sources: [
        { title: '课程讲义', snippet: '分区器决定 Reduce 分发。' }
      ]
    })

    expect(detail.pointId).toBe('9')
    expect(detail.tagList).toEqual(['MapReduce', '性能'])
    expect(detail.resourceList[0].resourceUrl).toBe('/media/partitioner.pdf')
    expect(detail.questionCount).toBe(6)
    expect(detail.recentPracticeText).toBe('2026-06-12 · 错误')
    expect(detail.graphRagSummary).toContain('键值对')
    expect(detail.graphRagSources[0].title).toBe('课程讲义')
  })
})
