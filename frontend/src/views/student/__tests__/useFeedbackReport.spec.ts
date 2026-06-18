/**
 * 学生反馈报告 composable 测试。
 *
 * :Project: adaptive-edu
 * :File: useFeedbackReport.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-15
 */
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, nextTick } from 'vue'
import { mount } from '@vue/test-utils'

import { useFeedbackReport } from '../useFeedbackReport'

const getFeedbackHistoryMock = vi.hoisted(() => vi.fn())
const getExamResultMock = vi.hoisted(() => vi.fn())
const getFeedbackMock = vi.hoisted(() => vi.fn())
const generateFeedbackMock = vi.hoisted(() => vi.fn())

vi.mock('@/api/student/exam', () => ({
  generateFeedback: generateFeedbackMock,
  getExamResult: getExamResultMock,
  getFeedback: getFeedbackMock,
  getFeedbackHistory: getFeedbackHistoryMock
}))

vi.mock('@/stores/course', () => ({
  useCourseStore: () => ({
    courseId: 12
  })
}))

vi.mock('vue-router', () => ({
  useRoute: () => ({ params: { reportId: '77' }, query: {} }),
  useRouter: () => ({
    push: vi.fn()
  })
}))

vi.mock('@/utils/feedback', () => ({
  appMessage: {
    error: vi.fn(),
    info: vi.fn(),
    success: vi.fn(),
    warning: vi.fn()
  }
}))

const FeedbackReportProbe = defineComponent({
  setup() {
    return { state: useFeedbackReport() }
  },
  template: '<div />'
})

async function flushPromises(): Promise<void> {
  await Promise.resolve()
  await Promise.resolve()
}

describe('useFeedbackReport', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    getExamResultMock.mockResolvedValue({})
    getFeedbackMock.mockResolvedValue({})
    getFeedbackHistoryMock.mockResolvedValue({
      reports: [
        {
          report_id: 1,
          exam_id: 12,
          exam_title: '已完成',
          status: 'completed',
          score: 88,
          total_score: 100,
          accuracy: 88,
          summary: '表现稳定',
          generated_at: '2026-06-15T11:00:00+08:00'
        }
      ]
    })
  })

  it('keeps the previous history list when reloading fails', async () => {
    const wrapper = mount(FeedbackReportProbe)
    await flushPromises()
    await nextTick()

    const state = wrapper.vm as unknown as {
      state: {
        feedbackHistory: { value: unknown[] }
        loadFeedbackHistory: () => Promise<void>
      }
    }

    expect(state.state.feedbackHistory.value).toHaveLength(1)

    getFeedbackHistoryMock.mockRejectedValueOnce(new Error('network'))
    await state.state.loadFeedbackHistory()
    await flushPromises()

    expect(state.state.feedbackHistory.value).toHaveLength(1)
    wrapper.unmount()
  })
})
