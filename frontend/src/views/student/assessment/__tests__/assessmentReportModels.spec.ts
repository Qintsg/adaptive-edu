/**
 * 测评报告模型单元测试。
 *
 * :Project: adaptive-edu
 * :File: assessmentReportModels.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-13
 */
import { normalizeAssessmentReportData } from '../assessmentReportModels'

describe('views/student/assessment/assessmentReportModels', () => {
  it('normalizes mastery, feedback and question details for report rendering', () => {
    const report = normalizeAssessmentReportData({
      score: 6,
      total_score: 10,
      correct_count: 1,
      total_count: 2,
      mastery: [
        { point_id: 11, point_name: '数组', mastery_rate: 0.42 },
        { point_id: 12, point_name: '排序', mastery_rate: 0.88 }
      ],
      feedback_report: {
        analysis: '需要巩固基础',
        knowledge_gaps: ['数组'],
        recommendations: ['先复习概念'],
        next_tasks: ['完成小测'],
        encouragement: '继续加油'
      },
      question_details: [
        {
          question_id: 21,
          content: '选择正确答案',
          is_correct: false,
          student_answer_display: 'B',
          correct_answer_display: 'A',
          options: [
            { value: 'A', label: '正确', is_correct_option: true },
            { value: 'B', label: '错误', is_student_selected: true }
          ]
        }
      ]
    })

    expect(report?.mastery[0]).toMatchObject({
      pointId: 11,
      name: '数组',
      masteryPercent: 42,
      level: '薄弱',
      isWeak: true
    })
    expect(report?.mastery[1].level).toBe('扎实')
    expect(report?.feedback?.knowledgeGaps).toEqual(['数组'])
    expect(report?.questionDetails[0].options[0].isCorrect).toBe(true)
    expect(report?.questionDetails[0].options[1].isSelected).toBe(true)
  })
})
