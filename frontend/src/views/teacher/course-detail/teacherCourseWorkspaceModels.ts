/**
 * 教师端课程工作区导航模型。
 *
 * :Project: adaptive-edu
 * :File: teacherCourseWorkspaceModels.ts
 * :Author: Qintsg
 * :Date: 2026-06-15
 */

import { normalizeIdentifier, type Identifier } from '../teacherViewUtils'

export type TeacherCourseWorkspaceKey = 'overview' | 'questions' | 'resources' | 'knowledge' | 'exams'

export interface TeacherCourseWorkspaceTab {
  key: TeacherCourseWorkspaceKey
  label: string
  description: string
  icon: string
  routeName: string
}

export const TEACHER_COURSE_WORKSPACE_TABS: TeacherCourseWorkspaceTab[] = [
  {
    key: 'overview',
    label: '课程概览',
    description: '查看课程统计、待办和风险学生',
    icon: 'Home',
    routeName: 'CourseDetail'
  },
  {
    key: 'questions',
    label: '题库管理',
    description: '筛选、编辑和导入题目',
    icon: 'Document',
    routeName: 'TeacherCourseWorkspaceQuestions'
  },
  {
    key: 'resources',
    label: '资源管理',
    description: '上传资源并维护知识点关联',
    icon: 'FolderOpened',
    routeName: 'TeacherCourseWorkspaceResources'
  },
  {
    key: 'knowledge',
    label: '知识图谱',
    description: '维护图谱结构与关联关系',
    icon: 'Connection',
    routeName: 'TeacherCourseWorkspaceKnowledge'
  },
  {
    key: 'exams',
    label: '作业管理',
    description: '组卷、发布与成绩分析',
    icon: 'DocumentCopy',
    routeName: 'TeacherCourseWorkspaceExams'
  }
]

const TEACHER_COURSE_WORKSPACE_ROUTE_KEY_MAP: Record<string, TeacherCourseWorkspaceKey> = {
  CourseDetail: 'overview',
  QuestionList: 'questions',
  ResourceManage: 'resources',
  KnowledgeManage: 'knowledge',
  ExamManage: 'exams',
  TeacherCourseWorkspaceQuestions: 'questions',
  TeacherCourseWorkspaceResources: 'resources',
  TeacherCourseWorkspaceKnowledge: 'knowledge',
  TeacherCourseWorkspaceExams: 'exams'
}

/**
 * 解析路由名称对应的工作区键。
 *
 * :param routeName: 路由名称。
 * :returns: 工作区键。
 */
export function resolveTeacherCourseWorkspaceKey(routeName: unknown): TeacherCourseWorkspaceKey {
  const routeKey = String(routeName || '')
  return TEACHER_COURSE_WORKSPACE_ROUTE_KEY_MAP[routeKey] || 'overview'
}

/**
 * 构造工作区路由路径。
 *
 * :param workspaceKey: 工作区键。
 * :param courseId: 课程标识。
 * :returns: 前端路由路径。
 */
export function buildTeacherCourseWorkspacePath(workspaceKey: TeacherCourseWorkspaceKey, courseId: Identifier | null | undefined): string {
  const normalizedCourseId = normalizeIdentifier(courseId)
  const coursePath = normalizedCourseId === null ? '/teacher/courses' : `/teacher/courses/${normalizedCourseId}`

  switch (workspaceKey) {
    case 'questions':
      return `${coursePath}/workspace/questions`
    case 'resources':
      return `${coursePath}/workspace/resources`
    case 'knowledge':
      return `${coursePath}/workspace/knowledge`
    case 'exams':
      return `${coursePath}/workspace/exams`
    case 'overview':
    default:
      return coursePath
  }
}

/**
 * 获取工作区导航项。
 *
 * :param workspaceKey: 工作区键。
 * :returns: 导航项。
 */
export function getTeacherCourseWorkspaceTab(workspaceKey: TeacherCourseWorkspaceKey): TeacherCourseWorkspaceTab {
  return TEACHER_COURSE_WORKSPACE_TABS.find((tab) => tab.key === workspaceKey) || TEACHER_COURSE_WORKSPACE_TABS[0]
}
