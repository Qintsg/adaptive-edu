/**
 * 课程 store 单元测试。
 *
 * :Project: adaptive-edu
 * :File: course.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import { createPinia, setActivePinia } from 'pinia'

import { useCourseStore } from '../course'

const requestGetMock = vi.hoisted(() => vi.fn())

vi.mock('@/api/index', () => ({
  default: {
    get: requestGetMock
  }
}))

describe('stores/course', () => {
  beforeEach(() => {
    localStorage.clear()
    requestGetMock.mockReset()
    setActivePinia(createPinia())
  })

  it('normalizes fetched courses and selects the first course by default', async () => {
    requestGetMock.mockResolvedValueOnce({
      courses: [
        { id: '10', name: '大数据技术', class_obj_id: '3', class_obj_name: '一班' }
      ]
    })
    const store = useCourseStore()

    const courses = await store.fetchCourses()

    expect(courses).toHaveLength(1)
    expect(store.courseId).toBe(10)
    expect(store.classId).toBe(3)
    expect(JSON.parse(localStorage.getItem('current_course') || '{}')).toMatchObject({
      course_id: 10,
      class_id: 3
    })
  })

  it('uses cache for repeated fetches within the ttl window', async () => {
    requestGetMock.mockResolvedValueOnce([{ course_id: 1, course_name: '课程 A' }])
    const store = useCourseStore()

    await store.fetchCourses()
    await store.fetchCourses()

    expect(requestGetMock).toHaveBeenCalledTimes(1)
  })

  it('restores selected course from local storage', () => {
    localStorage.setItem('current_course', JSON.stringify({
      course_id: '8',
      course_name: '人工智能',
      class_id: '6',
      class_name: '实验班'
    }))
    const store = useCourseStore()

    store.init()

    expect(store.courseId).toBe(8)
    expect(store.className).toBe('实验班')
  })

  it('clears invalid saved course JSON during init', () => {
    localStorage.setItem('current_course', '{bad json')
    const store = useCourseStore()

    store.init()

    expect(store.currentCourse).toBeNull()
    expect(localStorage.getItem('current_course')).toBeNull()
  })

  it('clears selection when removing the active course', () => {
    const store = useCourseStore()
    store.addCourse({ course_id: 2, course_name: '数据库' })
    store.selectCourse({ course_id: 2, course_name: '数据库' })

    store.removeCourse(2)

    expect(store.courseId).toBeNull()
    expect(localStorage.getItem('current_course')).toBeNull()
  })

  it('increments context version when switching class under the same course', () => {
    const store = useCourseStore()
    store.selectCourse({ course_id: 3, course_name: '算法', class_id: 1, class_name: '一班' })
    const previousVersion = store.courseContextVersion

    store.selectCourse({ course_id: 3, course_name: '算法', class_id: 2, class_name: '二班' })

    expect(store.courseContextKey).toBe('3::2')
    expect(store.courseContextVersion).toBe(previousVersion + 1)
  })

  it('switches to the matching class when the same course appears in multiple classes', () => {
    const store = useCourseStore()
    store.addCourse({ course_id: 4, course_name: '数据结构', class_id: 10, class_name: '一班' })
    store.addCourse({ course_id: 4, course_name: '数据结构', class_id: 11, class_name: '二班' })

    store.switchCourse(4, 11)

    expect(store.courseId).toBe(4)
    expect(store.classId).toBe(11)
    expect(store.className).toBe('二班')
  })
})
