/**
 * 教师端课程上下文共享逻辑。
 *
 * :Project: adaptive-edu
 * :File: useTeacherCourseContext.ts
 * :Author: Qintsg
 * :Date: 2026-06-15
 */

import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'

import { getClassProgress, getMyClasses } from '@/api/teacher/class'
import { getCourseDetail, getCourseStats } from '@/api/teacher/course'
import { getExams } from '@/api/teacher/exam'
import { getKnowledgePoints, getResources } from '@/api/teacher/knowledge'
import { getQuestions } from '@/api/teacher/question'
import { useCourseStore } from '@/stores/course'
import { appMessage } from '@/utils/feedback'
import {
  extractList,
  extractTotal,
  normalizeBoolean,
  normalizeIdentifier,
  normalizeNumber,
  normalizeText,
  type Identifier
} from './teacherViewUtils'
import {
  buildTeacherCourseWorkspacePath,
  TEACHER_COURSE_WORKSPACE_TABS,
  type TeacherCourseWorkspaceKey
} from './course-detail/teacherCourseWorkspaceModels'

export interface TeacherCourseSummary {
  id: Identifier
  name: string
  description: string
  isPublic: boolean
}

export interface TeacherCourseStatsModel {
  classCount: number
  studentCount: number
  knowledgeCount: number
  resourceCount: number
  questionCount: number
  examCount: number
}

export interface TeacherCourseRiskItem {
  classId: Identifier
  className: string
  studentId: Identifier
  studentName: string
  masteryPercent: number
  riskLevel: 'high' | 'medium' | 'low'
  actionUrl: string
}

export interface TeacherCourseTodoItem {
  kind: string
  title: string
  description: string
  actionUrl: string
  priority: number
}

export interface TeacherCourseQuickAction {
  title: string
  description: string
  actionUrl: string
  icon: string
  count: number
  countLabel: string
}

export interface TeacherCourseDashboardOverview {
  currentCourse: TeacherCourseSummary | null
  courseStats: TeacherCourseStatsModel
  recentClasses: Array<{ id: Identifier; name: string; studentCount: number }>
  recentTasks: TeacherCourseTodoItem[]
  riskStudents: TeacherCourseRiskItem[]
  quickActions: TeacherCourseQuickAction[]
}

function normalizeCourseSummary(value: unknown): TeacherCourseSummary {
  const course = value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {}
  return {
    id: normalizeIdentifier(course.course_id ?? course.id) ?? 0,
    name: normalizeText(course.course_name ?? course.name) || '未命名课程',
    description: normalizeText(course.course_description ?? course.description),
    isPublic: normalizeBoolean(course.is_public)
  }
}

function buildDefaultStats(): TeacherCourseStatsModel {
  return {
    classCount: 0,
    studentCount: 0,
    knowledgeCount: 0,
    resourceCount: 0,
    questionCount: 0,
    examCount: 0
  }
}

function normalizeRiskLevel(masteryPercent: number): 'high' | 'medium' | 'low' {
  if (masteryPercent < 40) return 'high'
  if (masteryPercent < 70) return 'medium'
  return 'low'
}

function normalizeRiskStudents(rawValue: unknown, fallbackCourseId: Identifier | null): TeacherCourseRiskItem[] {
  const rows = Array.isArray(rawValue)
    ? rawValue
    : rawValue && typeof rawValue === 'object'
      ? extractList(rawValue, ['students', 'results', 'items'])
      : []
  return rows
    .map((item) => {
      const riskItem = item && typeof item === 'object' ? item as Record<string, unknown> : {}
      const studentId = normalizeIdentifier(riskItem.user_id ?? riskItem.student_id ?? riskItem.id)
      const classId = normalizeIdentifier(riskItem.class_id ?? fallbackCourseId)
      if (studentId === null || classId === null) return null
      const masteryPercent = Math.max(0, Math.min(100, Math.round(normalizeNumber(riskItem.avg_mastery) * 100)))
      return {
        classId,
        className: normalizeText(riskItem.class_name) || '班级',
        studentId,
        studentName: normalizeText(riskItem.real_name ?? riskItem.username) || '未知学生',
        masteryPercent,
        riskLevel: normalizeRiskLevel(masteryPercent),
        actionUrl: `/teacher/classes/${classId}/students/${studentId}/profile`
      }
    })
    .filter((item): item is TeacherCourseRiskItem => item !== null)
    .sort((left, right) => left.masteryPercent - right.masteryPercent)
}

export function useTeacherCourseContext() {
  const route = useRoute()
  const courseStore = useCourseStore()
  const loading = ref(false)
  const loadError = ref('')
  const currentCourse = ref<TeacherCourseSummary | null>(null)
  const courseStats = ref<TeacherCourseStatsModel>(buildDefaultStats())
  const recentClasses = ref<Array<{ id: Identifier; name: string; studentCount: number }>>([])
  const recentTasks = ref<TeacherCourseTodoItem[]>([])
  const riskStudents = ref<TeacherCourseRiskItem[]>([])

  const courseId = computed(() => {
    const routeCourseId = normalizeIdentifier(route.params.courseId)
    return routeCourseId ?? courseStore.courseId ?? null
  })

  const hasCourse = computed(() => courseId.value !== null)

  const quickActions = computed(() => {
    const activeCourseId = courseId.value
    if (!activeCourseId) return []
    return TEACHER_COURSE_WORKSPACE_TABS
      .filter((tab) => tab.key !== 'overview')
      .map((tab) => {
        const countMap: Record<TeacherCourseWorkspaceKey, { count: number; countLabel: string }> = {
          overview: { count: recentClasses.value.length, countLabel: '班级' },
          questions: { count: courseStats.value.questionCount, countLabel: '题目' },
          resources: { count: courseStats.value.resourceCount, countLabel: '资源' },
          knowledge: { count: courseStats.value.knowledgeCount, countLabel: '知识点' },
          exams: { count: courseStats.value.examCount, countLabel: '作业' }
        }

        return {
          title: tab.label,
          description: tab.description,
          actionUrl: buildTeacherCourseWorkspacePath(tab.key, activeCourseId),
          icon: tab.icon,
          count: countMap[tab.key].count,
          countLabel: countMap[tab.key].countLabel
        }
      })
  })

  async function loadContext(): Promise<void> {
    const activeCourseId = courseId.value
    if (!activeCourseId) {
      currentCourse.value = null
      courseStats.value = buildDefaultStats()
      recentClasses.value = []
      recentTasks.value = []
      riskStudents.value = []
      loadError.value = ''
      return
    }

    loading.value = true
    loadError.value = ''
    currentCourse.value = {
      id: activeCourseId,
      name: '课程工作台',
      description: '',
      isPublic: false
    }
    try {
      const [courseDetail, courseStatsPayload, classListPayload, knowledgePayload, resourcePayload, questionPayload, examPayload] = await Promise.allSettled([
        getCourseDetail(activeCourseId),
        getCourseStats(activeCourseId),
        getMyClasses({ course_id: activeCourseId, page: 1, page_size: 10, size: 10 }),
        getKnowledgePoints(activeCourseId),
        getResources({ course_id: activeCourseId, page: 1, page_size: 1, size: 1 }),
        getQuestions({ course_id: activeCourseId, page: 1, page_size: 1, size: 1 }),
        getExams(activeCourseId, { page: 1, page_size: 1, size: 1 })
      ])

      if (courseDetail.status === 'fulfilled') {
        currentCourse.value = normalizeCourseSummary(courseDetail.value)
      }

      const statsPayload = courseStatsPayload.status === 'fulfilled' && courseStatsPayload.value && typeof courseStatsPayload.value === 'object'
        ? courseStatsPayload.value as Record<string, unknown>
        : {}
      courseStats.value = {
        classCount: normalizeNumber(statsPayload.class_count ?? statsPayload.classCount),
        studentCount: normalizeNumber(statsPayload.student_count ?? statsPayload.studentCount),
        knowledgeCount: knowledgePayload.status === 'fulfilled'
          ? extractTotal(knowledgePayload.value, extractList(knowledgePayload.value, ['points', 'results']).length)
          : 0,
        resourceCount: resourcePayload.status === 'fulfilled'
          ? extractTotal(resourcePayload.value, extractList(resourcePayload.value, ['resources', 'results']).length)
          : 0,
        questionCount: questionPayload.status === 'fulfilled'
          ? extractTotal(questionPayload.value, extractList(questionPayload.value, ['questions', 'results']).length)
          : 0,
        examCount: examPayload.status === 'fulfilled'
          ? extractTotal(examPayload.value, extractList(examPayload.value, ['exams', 'results']).length)
          : 0
      }

      if (classListPayload.status === 'fulfilled') {
        const classRows = extractList(classListPayload.value, ['classes', 'results'])
        recentClasses.value = classRows
          .map((item, index) => {
            const classItem = item && typeof item === 'object' ? item as Record<string, unknown> : {}
            const classId = normalizeIdentifier(classItem.class_id ?? classItem.id, index)
            if (classId === null) return null
            return {
              id: classId,
              name: normalizeText(classItem.class_name ?? classItem.name) || `班级 ${index + 1}`,
              studentCount: normalizeNumber(classItem.student_count)
            }
          })
          .filter((item): item is { id: Identifier; name: string; studentCount: number } => item !== null)
      }

      recentTasks.value = [
        {
          kind: 'questions',
          title: '检查题库更新',
          description: '确认本课程题库新增题目和知识点绑定是否完成。',
          actionUrl: `/teacher/courses/${activeCourseId}/workspace/questions`,
          priority: 10
        },
        {
          kind: 'resources',
          title: '检查资源上传',
          description: '确认课程资源已上传并完成知识点关联。',
          actionUrl: `/teacher/courses/${activeCourseId}/workspace/resources`,
          priority: 20
        },
        {
          kind: 'exams',
          title: '检查作业状态',
          description: '确认作业是否已发布并能进入成绩分析。',
          actionUrl: `/teacher/courses/${activeCourseId}/workspace/exams`,
          priority: 30
        }
      ]

      try {
        const classProgressTargets = recentClasses.value.slice(0, 3)
        const riskPayloads = await Promise.allSettled(
          classProgressTargets.map((classItem) => getClassProgress(classItem.id))
        )
        riskStudents.value = riskPayloads.flatMap((result, index) => {
          if (result.status !== 'fulfilled') return []
          const classItem = classProgressTargets[index]
          return normalizeRiskStudents(result.value, classItem.id).map((riskItem) => ({
            ...riskItem,
            className: classItem.name,
            actionUrl: `/teacher/classes/${classItem.id}/students/${riskItem.studentId}/profile`
          }))
        })
      } catch (error) {
        console.warn('加载班级风险失败:', error)
        riskStudents.value = []
      }

      try {
        const courseList = await courseStore.ensureCourse(activeCourseId)
        if (courseList !== null) {
          const matchedCourse = courseStore.courses.find((item) => item.course_id === courseList)
          if (matchedCourse) {
            currentCourse.value = normalizeCourseSummary(matchedCourse)
          }
        }
      } catch {
        // 课程 store 只作为增强缓存，失败不阻断页面首屏。
      }
    } catch (error) {
      console.error('加载教师课程上下文失败:', error)
      loadError.value = '教师课程上下文加载失败'
      appMessage.error('教师课程上下文加载失败')
    } finally {
      loading.value = false
    }
  }

  watch(courseId, () => {
    void loadContext()
  }, { immediate: true })

  return {
    courseId,
    courseStats,
    currentCourse,
    hasCourse,
    loadContext,
    loadError,
    loading,
    quickActions,
    recentClasses,
    recentTasks,
    riskStudents
  }
}
