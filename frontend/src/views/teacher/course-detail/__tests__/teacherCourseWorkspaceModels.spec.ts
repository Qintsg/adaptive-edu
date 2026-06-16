/**
 * 教师端课程工作区模型单元测试。
 *
 * :Project: adaptive-edu
 * :File: teacherCourseWorkspaceModels.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-15
 */
import { describe, expect, it } from 'vitest'

import {
  buildTeacherCourseWorkspacePath,
  getTeacherCourseWorkspaceTab,
  resolveTeacherCourseWorkspaceKey
} from '../teacherCourseWorkspaceModels'

describe('teacherCourseWorkspaceModels', () => {
  it('resolves route names to workspace keys', () => {
    expect(resolveTeacherCourseWorkspaceKey('TeacherCourseWorkspaceResources')).toBe('resources')
    expect(resolveTeacherCourseWorkspaceKey('QuestionList')).toBe('questions')
    expect(resolveTeacherCourseWorkspaceKey('unknown')).toBe('overview')
  })

  it('builds workspace paths from course ids', () => {
    expect(buildTeacherCourseWorkspacePath('questions', '12')).toBe('/teacher/courses/12/workspace/questions')
    expect(buildTeacherCourseWorkspacePath('overview', null)).toBe('/teacher/courses')
  })

  it('returns workspace metadata by key', () => {
    expect(getTeacherCourseWorkspaceTab('exams').label).toBe('作业管理')
  })
})
