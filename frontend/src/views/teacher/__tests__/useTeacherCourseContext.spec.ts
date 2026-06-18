/**
 * 教师端课程上下文 composable 单元测试。
 *
 * :Project: adaptive-edu
 * :File: useTeacherCourseContext.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-15
 */
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, nextTick } from 'vue'
import { mount } from '@vue/test-utils'

import { useCourseStore } from '@/stores/course'
import { useTeacherCourseContext } from '../useTeacherCourseContext'

const getCourseDetailMock = vi.hoisted(() => vi.fn())
const getCourseStatsMock = vi.hoisted(() => vi.fn())
const getMyClassesMock = vi.hoisted(() => vi.fn())
const getKnowledgePointsMock = vi.hoisted(() => vi.fn())
const getResourcesMock = vi.hoisted(() => vi.fn())
const getQuestionsMock = vi.hoisted(() => vi.fn())
const getExamsMock = vi.hoisted(() => vi.fn())
const getClassProgressMock = vi.hoisted(() => vi.fn())

vi.mock('@/api/teacher/course', () => ({
  getCourseDetail: getCourseDetailMock,
  getCourseStats: getCourseStatsMock,
  getMyCourses: vi.fn()
}))

vi.mock('@/api/teacher/class', () => ({
  getClassProgress: getClassProgressMock,
  getMyClasses: getMyClassesMock
}))

vi.mock('@/api/teacher/knowledge', () => ({
  getKnowledgePoints: getKnowledgePointsMock,
  getResources: getResourcesMock
}))

vi.mock('@/api/teacher/question', () => ({
  getQuestions: getQuestionsMock
}))

vi.mock('@/api/teacher/exam', () => ({
  getExams: getExamsMock
}))

vi.mock('@/utils/feedback', () => ({
  appMessage: {
    error: vi.fn(),
    info: vi.fn(),
    success: vi.fn(),
    warning: vi.fn()
  }
}))

vi.mock('vue-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-router')>()
  return {
    ...actual,
    useRoute: () => ({
      params: { courseId: '12' }
    })
  }
})

const TeacherCourseContextProbe = defineComponent({
  setup() {
    return { state: useTeacherCourseContext() }
  },
  template: '<div />'
})

async function flushPromises(): Promise<void> {
  await Promise.resolve()
  await Promise.resolve()
}

describe('views/teacher/useTeacherCourseContext', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
    vi.clearAllMocks()

    const courseStore = useCourseStore()
    courseStore.selectCourse({ course_id: 12, course_name: '大数据技术', class_id: 5, class_name: '一班' })

    getCourseDetailMock.mockResolvedValue({
      course_id: 12,
      course_name: '大数据技术',
      course_description: '课程简介',
      is_public: true
    })
    getCourseStatsMock.mockResolvedValue({
      class_count: 2,
      student_count: 48
    })
    getMyClassesMock.mockResolvedValue({
      classes: [
        { class_id: 5, class_name: '一班', student_count: 24 },
        { class_id: 6, class_name: '二班', student_count: 24 }
      ]
    })
    getKnowledgePointsMock.mockResolvedValue({ points: [{ id: 1 }, { id: 2 }, { id: 3 }] })
    getResourcesMock.mockResolvedValue({ resources: [{ id: 1 }, { id: 2 }] })
    getQuestionsMock.mockResolvedValue({ questions: [{ id: 1 }] })
    getExamsMock.mockResolvedValue({ exams: [{ id: 1 }, { id: 2 }] })
    getClassProgressMock.mockResolvedValue({
      students: [
        {
          user_id: 21,
          class_id: 5,
          class_name: '一班',
          real_name: '张同学',
          avg_mastery: 0.32
        }
      ]
    })
  })

  it('loads a teacher course overview and builds workspace actions', async () => {
    const wrapper = mount(TeacherCourseContextProbe)
    await flushPromises()
    await nextTick()
    await flushPromises()

    const state = wrapper.vm as unknown as {
      state: ReturnType<typeof useTeacherCourseContext>
    }

    expect(state.state.currentCourse.value?.name).toBe('大数据技术')
    expect(state.state.courseStats.value.resourceCount).toBe(2)
    expect(state.state.quickActions.value[0].actionUrl).toBe('/teacher/courses/12/workspace/questions')
    expect(state.state.recentClasses.value).toHaveLength(2)
    expect(state.state.riskStudents.value[0].studentName).toBe('张同学')

    wrapper.unmount()
  })
})
