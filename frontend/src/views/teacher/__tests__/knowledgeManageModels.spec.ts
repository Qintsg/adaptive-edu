/**
 * 教师端知识图谱管理模型单元测试。
 *
 * :Project: adaptive-edu
 * :File: knowledgeManageModels.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-16
 */
import {
  buildKnowledgeRelationRows,
  hasPrerequisiteCycle,
  normalizeKnowledgeImportResponse,
  type KnowledgeRelationRecord
} from '../knowledgeManageModels'

describe('views/teacher/knowledgeManageModels', () => {
  it('normalizes import preview row errors and confirmation state', () => {
    const response = normalizeKnowledgeImportResponse({
      confirm_required: true,
      preview: {
        source_name: 'map.json',
        node_count: 2,
        edge_count: 1,
        chapter_count: 1,
        relation_types: ['prerequisite'],
        preview_rows: [
          {
            row_no: 1,
            point_id: 'a',
            point_name: 'A',
            chapter: '第一章',
            incoming_relations: 0,
            outgoing_relations: 1,
            relation_types: 'prerequisite'
          }
        ],
        row_errors: [
          {
            row_no: 1,
            scope: 'relation',
            message: '关系端点必须引用导入文件中的知识点'
          }
        ],
        duplicate_names: ['A'],
        impact_summary: {
          question_count: 2,
          resource_count: 1
        },
        can_confirm: false
      }
    })

    expect(response.preview.rowErrors).toHaveLength(1)
    expect(response.preview.rowErrors[0].scope).toBe('relation')
    expect(response.preview.duplicateNames).toEqual(['A'])
    expect(response.preview.impactSummary.questionCount).toBe(2)
    expect(response.preview.canConfirm).toBe(false)
  })

  it('labels relation rows and detects prerequisite cycles', () => {
    const relations: KnowledgeRelationRecord[] = [
      {
        relationId: 'r1',
        fromPointId: '1',
        fromPointName: 'A',
        toPointId: '2',
        toPointName: 'B',
        relationTypeText: 'prerequisite'
      },
      {
        relationId: 'r2',
        fromPointId: '2',
        fromPointName: 'B',
        toPointId: '3',
        toPointName: 'C',
        relationTypeText: 'prerequisite'
      }
    ]

    expect(buildKnowledgeRelationRows(relations)[0].relationLabel).toBe('先修关系')
    expect(hasPrerequisiteCycle(relations, '3', '1')).toBe(true)
    expect(hasPrerequisiteCycle(relations, '1', '3', 'r1')).toBe(false)
  })
})
