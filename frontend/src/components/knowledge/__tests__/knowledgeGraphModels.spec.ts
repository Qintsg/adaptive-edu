/**
 * 知识图谱组件模型测试。
 *
 * :Project: adaptive-edu
 * :File: knowledgeGraphModels.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-13
 */
import { describe, expect, it } from 'vitest'

import {
  buildChapterOptions,
  buildKnowledgeGraphOption,
  filterKnowledgeGraph,
  getMasteryBand,
  normalizeGraphData,
  type KnowledgeGraphDataModel
} from '../knowledgeGraphModels'

function buildLargeGraph(size: number): KnowledgeGraphDataModel {
  return {
    nodes: Array.from({ length: size }, (_, index) => ({
      nodeId: `node-${index}`,
      pointId: `${index}`,
      nodeName: `知识点 ${index}`,
      chapterText: `章节 ${index % 3}`,
      nodeDescription: '',
      masteryRate: index % 2 === 0 ? 0.82 : 0.36,
      nodeType: 'knowledge'
    })),
    edges: Array.from({ length: size - 1 }, (_, index) => ({
      edgeId: `edge-${index}`,
      sourceNodeId: `node-${index}`,
      targetNodeId: `node-${index + 1}`,
      relationType: 'prerequisite'
    }))
  }
}

describe('knowledgeGraphModels', () => {
  it('normalizes graph data and mastery bands', () => {
    const graph = normalizeGraphData({
      nodes: [
        { id: 1, point_id: 1, name: 'HDFS', chapter: '第一章', mastery_rate: 88 },
        { id: 2, point_id: 2, name: 'Shuffle', chapter: '第二章' }
      ],
      edges: [
        { id: 4, source: 1, target: 2, relation_type: 'related' }
      ]
    })

    expect(graph.nodes[0]).toMatchObject({
      nodeId: '1',
      pointId: '1',
      masteryRate: 0.88
    })
    expect(getMasteryBand(graph.nodes[0].masteryRate)).toBe('mastered')
    expect(getMasteryBand(graph.nodes[1].masteryRate)).toBe('unknown')
    expect(graph.edges[0].relationType).toBe('related')
  })

  it('filters by chapter, mastery and keyword while keeping related context', () => {
    const graph = normalizeGraphData({
      nodes: [
        { id: 1, point_id: 1, name: 'HDFS', chapter: '第一章', mastery_rate: 0.9 },
        { id: 2, point_id: 2, name: 'MapReduce', chapter: '第二章', mastery_rate: 0.45 },
        { id: 3, point_id: 3, name: 'Shuffle', chapter: '第二章', mastery_rate: 0.7 }
      ],
      edges: [
        { id: 'a', source: 2, target: 3, relation_type: 'prerequisite' }
      ]
    })

    const visibleGraph = filterKnowledgeGraph(graph, {
      chapter: '第二章',
      masteryBand: 'weak',
      keyword: 'Map'
    })

    expect(visibleGraph.nodes.map((node) => node.nodeName)).toEqual(['MapReduce', 'Shuffle'])
    expect(visibleGraph.relatedNodeIds.has('3')).toBe(true)
    const chapterValues = buildChapterOptions(graph.nodes).map((option) => option.value)
    expect(chapterValues).toHaveLength(2)
    expect(chapterValues).toEqual(expect.arrayContaining(['第一章', '第二章']))
  })

  it('uses circular progressive mode for large graphs', () => {
    const option = buildKnowledgeGraphOption({
      data: buildLargeGraph(301),
      filters: { chapter: '', masteryBand: '', keyword: '' },
      mode: 'view',
      themeMode: 'light',
      zoom: 1
    })
    const seriesList = Array.isArray(option.series) ? option.series : []
    const series = seriesList[0] as Record<string, unknown>

    expect(option.animation).toBe(false)
    expect(series.layout).toBe('circular')
    expect(series.progressive).toBe(600)
  })
})
