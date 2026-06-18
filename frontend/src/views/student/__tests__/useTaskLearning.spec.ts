/**
 * 任务学习 composable 测试。
 *
 * :Project: adaptive-edu
 * :File: useTaskLearning.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-18
 */
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, nextTick } from 'vue'
import { mount } from '@vue/test-utils'

import { useTaskLearning } from '../useTaskLearning'

const getAINodeIntroMock = vi.hoisted(() => vi.fn())
const completePathNodeMock = vi.hoisted(() => vi.fn())
const completeResourceMock = vi.hoisted(() => vi.fn())
const getAIResourcesMock = vi.hoisted(() => vi.fn())
const getNodeExamsMock = vi.hoisted(() => vi.fn())
const getPathNodeDetailMock = vi.hoisted(() => vi.fn())
const getStageTestMock = vi.hoisted(() => vi.fn())
const submitStageTestMock = vi.hoisted(() => vi.fn())
const appMessageWarningMock = vi.hoisted(() => vi.fn())
const routeState = vi.hoisted(() => ({
  params: { nodeId: '7' } as Record<string, unknown>,
  query: {} as Record<string, unknown>
}))
const routerPushMock = vi.hoisted(() => vi.fn())

vi.mock('@/api/student/ai', () => ({
  getAINodeIntro: getAINodeIntroMock
}))

vi.mock('@/api/student/learning', () => ({
  completePathNode: completePathNodeMock,
  completeResource: completeResourceMock,
  getAIResources: getAIResourcesMock,
  getNodeExams: getNodeExamsMock,
  getPathNodeDetail: getPathNodeDetailMock,
  getStageTest: getStageTestMock,
  submitStageTest: submitStageTestMock
}))

vi.mock('@/composables/useStudentAIStream', () => ({
  useStudentAIStream: () => ({
    closeSocket: vi.fn(),
    createAssistantMessage: () => ({
      role: 'assistant',
      content: '',
      sources: [],
      matchedPoint: null,
      mode: '',
      queryModes: [],
      keyPoints: [],
      aiMeta: null,
      streamed: false
    }),
    loading: { value: false },
    sendStreamMessage: vi.fn(),
    stageText: { value: '' }
  })
}))

vi.mock('@/utils/feedback', () => ({
  appDialog: {
    confirm: vi.fn()
  },
  appMessage: {
    error: vi.fn(),
    success: vi.fn(),
    warning: appMessageWarningMock
  }
}))

vi.mock('vue-router', async (importOriginal) => {
  const actualRouter = await importOriginal<typeof import('vue-router')>()
  return {
    ...actualRouter,
    useRoute: () => routeState,
    useRouter: () => ({
      push: routerPushMock
    })
  }
})

const TaskLearningProbe = defineComponent({
  setup() {
    return useTaskLearning()
  },
  template: '<div />'
})

interface TaskLearningProbeState {
  allCompleted: boolean
  loading: boolean
}

async function flushPromises(): Promise<void> {
  await Promise.resolve()
  await Promise.resolve()
}

describe('useTaskLearning', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    setActivePinia(createPinia())
    routeState.params = { nodeId: '7' }
    routeState.query = {}
    getPathNodeDetailMock.mockResolvedValue({
      node_id: 7,
      node_title: 'HDFS 导学',
      knowledge_point_id: 5,
      knowledge_point_name: 'HDFS'
    })
    getAIResourcesMock.mockResolvedValue({
      internal_resources: [],
      external_resources: []
    })
    getAINodeIntroMock.mockResolvedValue({})
    getNodeExamsMock.mockResolvedValue({ exams: [] })
    getStageTestMock.mockResolvedValue({ questions: [] })
  })

  it('stops loading when route node id is missing', async () => {
    routeState.params = {}

    const wrapper = mount(TaskLearningProbe)
    await nextTick()
    await flushPromises()

    const state = wrapper.vm as unknown as TaskLearningProbeState

    expect(state.loading).toBe(false)
    expect(getPathNodeDetailMock).not.toHaveBeenCalled()
    expect(appMessageWarningMock).toHaveBeenCalledWith('缺少任务节点ID')
    wrapper.unmount()
  })

  it('allows completion flow when there are no required resources', async () => {
    const wrapper = mount(TaskLearningProbe)
    await nextTick()
    await flushPromises()

    const state = wrapper.vm as unknown as TaskLearningProbeState

    expect(state.loading).toBe(false)
    expect(state.allCompleted).toBe(true)
    wrapper.unmount()
  })
})
