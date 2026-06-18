/**
 * 班级详情模型归一化测试。
 *
 * :Project: adaptive-edu
 * :File: classDetailModels.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-17
 */
import { describe, expect, it } from 'vitest'

import {
  buildStudentProfilesCsv,
  normalizeStudentResponse
} from '../class-detail/classDetailModels'

describe('views/teacher/classDetailModels', () => {
  it('normalizes student profile metrics for cross-student comparison', () => {
    const response = normalizeStudentResponse({
      course: { course_id: 12, course_name: '大数据技术' },
      courses: [{ course_id: 12, course_name: '大数据技术' }],
      class_average_mastery_percent: 68.5,
      weekly_active: 1,
      profiles: [{
        user_id: 7,
        real_name: '张同学',
        username: 'zhang',
        student_id: 'S001',
        average_mastery_percent: 42.3,
        class_average_mastery_percent: 68.5,
        weak_mastery_count: 4,
        answer_total: 9,
        answer_accuracy: 55.5,
        last_active_at: '2026-06-17T10:00:00+08:00',
        risk: {
          level: 'high',
          label: '高风险',
          reasons: ['平均掌握度低于 60%', '4 个薄弱知识点']
        }
      }]
    })

    expect(response.currentCourseId).toBe(12)
    expect(response.currentCourseName).toBe('大数据技术')
    expect(response.classAverageMasteryPercent).toBe(68.5)
    expect(response.courseOptions[0].label).toBe('大数据技术')
    expect(response.students[0].averageMasteryPercent).toBe(42.3)
    expect(response.students[0].riskRank).toBe(3)
    expect(response.students[0].riskReasons).toContain('4 个薄弱知识点')
  })

  it('builds BOM CSV and escapes values', () => {
    const response = normalizeStudentResponse({
      course: { course_id: 12, course_name: '大数据技术' },
      profiles: [{
        user_id: 7,
        real_name: '张,同学',
        username: 'zhang',
        average_mastery_percent: 42,
        class_average_mastery_percent: 68,
        risk: { label: '需关注', reasons: ['原因"A"'] }
      }]
    })

    const csv = buildStudentProfilesCsv(response.students, '一班', '大数据技术')

    expect(csv.charCodeAt(0)).toBe(0xfeff)
    expect(csv).toContain('"张,同学"')
    expect(csv).toContain('"原因""A"""')
  })

  it('keeps explicit zero weekly active count', () => {
    const response = normalizeStudentResponse({
      weekly_active: 0,
      profiles: [{
        user_id: 7,
        real_name: '张同学',
        last_active_at: '2026-06-17T10:00:00+08:00'
      }]
    })

    expect(response.weeklyActive).toBe(0)
  })
})
