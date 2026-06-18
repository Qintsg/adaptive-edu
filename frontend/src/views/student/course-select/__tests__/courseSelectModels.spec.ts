/**
 * 学生课程选择视图模型测试。
 *
 * :Project: adaptive-edu
 * :File: courseSelectModels.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-13
 */
import { describe, expect, it } from 'vitest'

import {
  buildTermOptions,
  filterCourseSelections,
  formatProgressPercent,
  normalizeCourseListResponse
} from '../courseSelectModels'

describe('courseSelectModels', () => {
  it('normalizes course stats and current class from list response', () => {
    const model = normalizeCourseListResponse({
      current_course_id: '12',
      current_class_id: '5',
      courses: [
        {
          course_id: '12',
          course_name: '大数据技术',
          class_id: '5',
          class_name: '一班',
          term: '2026春',
          teacher_name: '秦老师',
          knowledge_count: '9',
          resource_count: 6,
          completed_nodes: 3,
          total_nodes: 8,
          progress_rate: 0.375
        }
      ]
    })

    expect(model.currentCourseId).toBe(12)
    expect(model.currentClassId).toBe(5)
    expect(model.items[0]).toMatchObject({
      name: '大数据技术',
      className: '一班',
      term: '2026春',
      knowledgeCount: 9,
      resourceCount: 6,
      completedNodes: 3,
      totalNodes: 8,
      progressRate: 0.375,
      selectionKey: '12::5'
    })
  })

  it('filters by debounced keyword and term', () => {
    const model = normalizeCourseListResponse({
      courses: [
        { course_id: 1, course_name: '大数据技术', class_name: '一班', teacher_name: '秦老师', term: '2026春' },
        { course_id: 2, course_name: '软件工程', class_name: '二班', teacher_name: '李老师', term: '2026秋' }
      ]
    })

    expect(filterCourseSelections(model.items, '秦', '').map((course) => course.name)).toEqual(['大数据技术'])
    expect(filterCourseSelections(model.items, '', '2026秋').map((course) => course.name)).toEqual(['软件工程'])
    expect(buildTermOptions(model.items)).toEqual([
      { label: '全部学期', value: '' },
      { label: '2026春', value: '2026春' },
      { label: '2026秋', value: '2026秋' }
    ])
  })

  it('formats progress percent in a bounded way', () => {
    expect(formatProgressPercent(0.375)).toBe(38)
    expect(formatProgressPercent(1.5)).toBe(100)
    expect(formatProgressPercent(-1)).toBe(0)
  })
})
