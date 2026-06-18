/**
 * 学生选课页状态与班级加入逻辑。
 *
 * :Project: adaptive-edu
 * :File: useCourseSelectView.ts
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { getCourses, selectCourse as selectCourseApi } from '@/api/course'
import { joinClass as apiJoinClass } from '@/api/student/class'
import { useCourseStore } from '@/stores/course'
import { useAssessmentStore } from '@/stores/assessment'
import { appMessage } from '@/utils/feedback'
import { generateCoverStyle } from '@/utils/courseCover'
import { asRecord, extractList, normalizeIdentifier, normalizeText, type Identifier } from '../studentViewUtils'
import {
  buildTermOptions,
  filterCourseSelections,
  formatProgressPercent,
  normalizeCourseListResponse,
  normalizeCourseSummary,
  type CourseSelectionItem
} from './courseSelectModels'

const SEARCH_DEBOUNCE_MS = 300

/**
 * 使用学生选课页状态。
 *
 * :returns: 选课页状态与动作。
 */
export function useCourseSelectView() {
  const router = useRouter()
  const route = useRoute()
  const courseStore = useCourseStore()
  const assessmentStore = useAssessmentStore()
  const currentCourseId = computed(() => courseStore.courseId)
  const currentClassId = computed(() => courseStore.classId)
  const selectedCourseKey = ref('')
  const loading = ref(false)
  const submitting = ref(false)
  const joiningClass = ref(false)
  const showJoinDialog = ref(false)
  const joinForm = reactive({ invitationCode: '' })
  const courses = ref<CourseSelectionItem[]>([])
  const searchKeyword = ref('')
  const debouncedSearchKeyword = ref('')
  const termFilter = ref('')
  let searchTimer: number | null = null

  const termOptions = computed(() => buildTermOptions(courses.value))
  const filteredCourses = computed(() => filterCourseSelections(
    courses.value,
    debouncedSearchKeyword.value,
    termFilter.value
  ))
  const hasFilter = computed(() => Boolean(normalizeText(debouncedSearchKeyword.value) || normalizeText(termFilter.value)))
  const selectedCourse = computed(() => findCourseBySelectionKey(selectedCourseKey.value) || null)
  const lastCourse = computed(() => {
    if (!currentCourseId.value) return null
    return findCourseByIdentity(currentCourseId.value, currentClassId.value) || null
  })
  const canContinueLastCourse = computed(() => Boolean(lastCourse.value))

  /**
   * 获取课程封面样式。
   *
   * :param course: 课程项。
   * :returns: CSS 样式。
   */
  function getCoverStyle(course: CourseSelectionItem): Record<string, string> {
    return generateCoverStyle(course.id, course.name)
  }

  /**
   * 判断课程是否选中。
   *
   * :param course: 课程项。
   * :returns: 是否选中。
   */
  function isSelected(course: CourseSelectionItem): boolean {
    return selectedCourseKey.value === course.selectionKey
  }

  /**
   * 加载课程列表。
   *
   * :returns: 无返回值。
   */
  async function loadCourses(): Promise<void> {
    loading.value = true
    try {
      const courseList = normalizeCourseListResponse(await getCourses())
      courses.value = courseList.items

      const preferredCourseId = currentCourseId.value ?? courseList.currentCourseId
      const preferredClassId = currentClassId.value ?? courseList.currentClassId
      const restoredCourse = preferredCourseId === null
        ? null
        : findCourseByIdentity(preferredCourseId, preferredClassId)
      selectedCourseKey.value = restoredCourse ? restoredCourse.selectionKey : ''
      if (!selectedCourseKey.value && courses.value.length) {
        selectedCourseKey.value = courses.value[0].selectionKey
      }
    } catch (error) {
      console.error('获取课程列表失败:', error)
      appMessage.error('获取课程列表失败，请刷新重试')
    } finally {
      loading.value = false
    }
  }

  /**
   * 加入班级。
   *
   * :returns: 无返回值。
   */
  async function handleJoinClass(): Promise<void> {
    const invitationCode = normalizeText(joinForm.invitationCode)
    if (!invitationCode) {
      appMessage.warning('请输入班级邀请码')
      return
    }

    joiningClass.value = true
    try {
      const joinedClass = await apiJoinClass({ code: invitationCode })
      await refreshCoursesAfterJoin(joinedClass)
      showJoinDialog.value = false
      joinForm.invitationCode = ''

      if (courses.value.length) {
        appMessage.success('已加入班级，请选择课程进入学习')
      } else {
        appMessage.success('已加入班级，待老师发布课程后即可开始学习')
      }
    } catch (error) {
      console.error('加入班级失败:', error)
      const payload = asRecord(error)
      if (!payload.handledByInterceptor) {
        appMessage.error(normalizeText(payload.message) || '加入失败，请检查邀请码是否正确')
      }
    } finally {
      joiningClass.value = false
    }
  }

  /**
   * 选择课程。
   *
   * :param course: 课程项。
   * :returns: 无返回值。
   */
  function handleSelectCourse(course: CourseSelectionItem): void {
    if (selectedCourseKey.value !== course.selectionKey) {
      selectedCourseKey.value = course.selectionKey
    }
  }

  /**
   * 继续进入上次课程。
   *
   * :returns: 无返回值。
   */
  async function continueLastCourse(): Promise<void> {
    const course = lastCourse.value
    if (!course) return
    selectedCourseKey.value = course.selectionKey
    await confirmSelect()
  }

  /**
   * 清空搜索与筛选。
   *
   * :returns: 无返回值。
   */
  function resetFilters(): void {
    searchKeyword.value = ''
    debouncedSearchKeyword.value = ''
    termFilter.value = ''
  }

  /**
   * 确认进入课程。
   *
   * :returns: 无返回值。
   */
  async function confirmSelect(): Promise<void> {
    if (!selectedCourseKey.value) return
    const course = findCourseBySelectionKey(selectedCourseKey.value)
    if (!course) return

    submitting.value = true
    try {
      await selectCourseApi({
        course_id: course.id,
        class_id: course.classId
      })

      courseStore.setCurrentCourse({
        course_id: course.id,
        course_name: course.name,
        class_id: course.classId,
        class_name: course.className
      })
      assessmentStore.invalidateStatusCache()
      assessmentStore.reset()

      appMessage.success(`欢迎进入 ${course.name}`)
      await router.push(resolveRedirectTarget())
    } catch (error) {
      console.error('选择课程失败:', error)
      appMessage.error('进入课程失败，请重试')
    } finally {
      submitting.value = false
    }
  }

  /**
   * 解析选课后的目标路由。
   *
   * :returns: 路由地址。
   */
  function resolveRedirectTarget(): string {
    const redirect = route.query.redirect
    const redirectValue = Array.isArray(redirect) ? redirect[0] : redirect
    const normalizedRedirect = normalizeText(redirectValue)
    if (normalizedRedirect.startsWith('/student') && !normalizedRedirect.startsWith('/student/course-select')) {
      return normalizedRedirect
    }
    return '/student/dashboard'
  }

  /**
   * 按 ID 查找课程。
   *
   * :param courseIdValue: 课程 ID。
   * :returns: 课程项。
   */
  function findCourseById(courseIdValue: unknown): CourseSelectionItem | undefined {
    return courses.value.find(course => String(course.id) === String(courseIdValue))
  }

  /**
   * 按课程和班级身份查找课程。
   *
   * :param courseIdValue: 课程 ID。
   * :param classIdValue: 班级 ID。
   * :returns: 课程项。
   */
  function findCourseByIdentity(courseIdValue: unknown, classIdValue: unknown = null): CourseSelectionItem | undefined {
    const exactCourse = courses.value.find(course => (
      String(course.id) === String(courseIdValue) &&
      String(course.classId ?? '') === String(classIdValue ?? '')
    ))
    return exactCourse || findCourseById(courseIdValue)
  }

  /**
   * 按选择 key 查找课程。
   *
   * :param selectionKey: 选择 key。
   * :returns: 课程项。
   */
  function findCourseBySelectionKey(selectionKey: string): CourseSelectionItem | undefined {
    return courses.value.find(course => course.selectionKey === selectionKey)
  }

  /**
   * 加入班级后刷新课程上下文。
   *
   * :param joinedClass: 加入班级响应。
   * :returns: 无返回值。
   */
  async function refreshCoursesAfterJoin(joinedClass: unknown): Promise<void> {
    const joinedCourse = resolveJoinedCourseIdentity(joinedClass)
    courseStore.invalidateCoursesCache()
    const refreshedCourses = await courseStore.fetchCourses()
    courses.value = refreshedCourses.map((course, index) => normalizeCourseSummary(course, index))

    const preferredCourse = joinedCourse.courseId === null
      ? null
      : findCourseByIdentity(joinedCourse.courseId, joinedCourse.classId)
    if (preferredCourse) {
      selectedCourseKey.value = preferredCourse.selectionKey
    } else if (!selectedCourseKey.value && courses.value.length) {
      selectedCourseKey.value = courses.value[0].selectionKey
    }
  }

  onMounted(() => {
    void loadCourses()
  })

  watch(searchKeyword, (keyword) => {
    if (searchTimer) window.clearTimeout(searchTimer)
    searchTimer = window.setTimeout(() => {
      debouncedSearchKeyword.value = keyword
      searchTimer = null
    }, SEARCH_DEBOUNCE_MS)
  })

  return {
    canContinueLastCourse,
    confirmSelect,
    continueLastCourse,
    courses,
    filteredCourses,
    formatProgressPercent,
    getCoverStyle,
    handleJoinClass,
    handleSelectCourse,
    hasFilter,
    isSelected,
    joinForm,
    joiningClass,
    lastCourse,
    loading,
    normalizeText,
    resetFilters,
    searchKeyword,
    selectedCourseKey,
    selectedCourse,
    showJoinDialog,
    submitting,
    termFilter,
    termOptions
  }
}

/**
 * 解析加入班级后推荐课程身份。
 *
 * :param joinedClass: 加入班级响应。
 * :returns: 课程和班级 ID。
 */
function resolveJoinedCourseIdentity(joinedClass: unknown): {
  courseId: Identifier | null
  classId: Identifier | null
} {
  const classInfo = asRecord(joinedClass)
  const firstPublishedCourse = asRecord(extractList(classInfo.courses, [])[0])
  return {
    courseId: normalizeIdentifier(classInfo.course_id ?? firstPublishedCourse.course_id),
    classId: normalizeIdentifier(classInfo.class_id ?? classInfo.id)
  }
}
