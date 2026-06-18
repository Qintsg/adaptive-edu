/**
 * 学生学习路径 composable 单元测试。
 *
 * :Project: adaptive-edu
 * :File: useLearningPath.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-14
 */
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, nextTick } from 'vue'
import { mount } from '@vue/test-utils'

import { useCourseStore } from '@/stores/course'
import { useLearningPath } from '../useLearningPath'
import type { StudentDashboardOverview } from '@/api/student/learning'

const getLearningPathMock = vi.hoisted(() => vi.fn())
const refreshLearningPathWithAIMock = vi.hoisted(() => vi.fn())
const skipPathNodeMock = vi.hoisted(() => vi.fn())
const startLearningNodeMock = vi.hoisted(() => vi.fn())
const completePathNodeMock = vi.hoisted(() => vi.fn())
const getStudentDashboardOverviewMock = vi.hoisted(() => vi.fn())
const getAgentRunMock = vi.hoisted(() => vi.fn())
const applyGeneratedResourcesToPathMock = vi.hoisted(() => vi.fn())
const routeState = vi.hoisted(() => ({
  query: {} as Record<string, unknown>
}))
const requestGetMock = vi.hoisted(() => vi.fn())
const requestPostMock = vi.hoisted(() => vi.fn())

vi.mock('@/api/index', () => ({
  default: {
    get: requestGetMock,
    post: requestPostMock
  }
}))

vi.mock('@/api/student/learning', () => ({
  completePathNode: completePathNodeMock,
  getLearningPath: getLearningPathMock,
  getStudentDashboardOverview: getStudentDashboardOverviewMock,
  refreshLearningPathWithAI: refreshLearningPathWithAIMock,
  skipPathNode: skipPathNodeMock,
  startLearningNode: startLearningNodeMock
}))

vi.mock('@/api/student/agent', () => ({
  applyGeneratedResourcesToPath: applyGeneratedResourcesToPathMock,
  getAgentRun: getAgentRunMock
}))

vi.mock('vue-router', () => ({
  useRoute: () => routeState,
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn()
  })
}))

const dashboardOverviewStub = {
  progress: 0,
  study_time: 0,
  completed_nodes: 0,
  total_nodes: 0,
  mastered_points: 0,
  nodes_preview: [],
  recent_mastery: [],
  pending_exams: [],
  continue_node: null,
  todo: [],
  weak_points: [],
  recent_activity: [],
  latest_feedback: null,
  agent_run: null
} satisfies StudentDashboardOverview

const LearningPathProbe = defineComponent({
  setup() {
    return useLearningPath()
  },
  template: '<div />'
})

interface LearningPathProbeState {
  refreshingPath: boolean
  showRefreshingAnimation: boolean
  loadError: string
  agentSuggestionLoading: boolean
  selectedNodeLabel: string
}

async function flushPromises(): Promise<void> {
  await Promise.resolve()
  await Promise.resolve()
}

describe('useLearningPath', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.clearAllMocks()
    setActivePinia(createPinia())
    routeState.query = {}
    getStudentDashboardOverviewMock.mockResolvedValue(dashboardOverviewStub)
    getAgentRunMock.mockResolvedValue(null)
  })

  afterEach(() => {
    vi.runOnlyPendingTimers()
    vi.useRealTimers()
  })

  it('clears refreshing state and stale polling when the course changes', async () => {
    getLearningPathMock
      .mockResolvedValueOnce({
        generating: true,
        need_assessment: false,
        nodes: []
      })
      .mockResolvedValueOnce({
        generating: false,
        need_assessment: false,
        nodes: [
          {
            node_id: 21,
            order_index: 1,
            title: '课程导学',
            status: 'current',
            estimated_minutes: 15,
            node_type: 'study'
          }
        ]
      })

    const store = useCourseStore()
    const wrapper = mount(LearningPathProbe)

    store.selectCourse({ course_id: 1, course_name: '课程 A' })
    await nextTick()
    await flushPromises()

    const state = wrapper.vm as unknown as LearningPathProbeState

    expect(getLearningPathMock).toHaveBeenCalledTimes(1)
    expect(state.refreshingPath).toBe(true)
    expect(state.showRefreshingAnimation).toBe(true)

    store.selectCourse({ course_id: 2, course_name: '课程 B' })
    await nextTick()
    await flushPromises()

    expect(getLearningPathMock).toHaveBeenCalledTimes(2)
    expect(state.refreshingPath).toBe(false)
    expect(state.showRefreshingAnimation).toBe(false)
    expect(state.loadError).toBe('')
    expect(state.agentSuggestionLoading).toBe(false)

    await vi.advanceTimersByTimeAsync(2000)

    expect(getLearningPathMock).toHaveBeenCalledTimes(2)
    wrapper.unmount()
  })

  it('focuses the node requested in the route query', async () => {
    routeState.query = {
      focus_point_id: 'kp-1',
      source: 'profile'
    }
    getLearningPathMock.mockResolvedValueOnce({
      generating: false,
      need_assessment: false,
      nodes: [
        {
          node_id: 21,
          order_index: 1,
          title: '课程导学',
          status: 'current',
          estimated_minutes: 15,
          knowledge_point_id: 'kp-1',
          knowledge_point_name: '导学',
          node_type: 'study'
        }
      ]
    })

    const store = useCourseStore()
    const wrapper = mount(LearningPathProbe)

    store.selectCourse({ course_id: 1, course_name: '课程 A' })
    await nextTick()
    await flushPromises()

    const state = wrapper.vm as unknown as LearningPathProbeState

    expect(state.selectedNodeLabel).toBe('导学')
    wrapper.unmount()
  })
})
