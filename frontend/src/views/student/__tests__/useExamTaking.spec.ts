/**
 * 考试作答状态 composable 测试。
 *
 * :Project: adaptive-edu
 * :File: useExamTaking.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-15
 */
import { defineComponent, nextTick } from 'vue'
import { mount } from '@vue/test-utils'

import { useExamTaking } from '../useExamTaking'
import { getExamDetail, getExamDraft, saveExamDraft, submitExam } from '@/api/student/exam'
import { appMessage } from '@/utils/feedback'

const routerReplace = vi.hoisted(() => vi.fn())
const routeState = vi.hoisted(() => ({
  params: { examId: '77' },
  query: {}
}))

vi.mock('vue-router', () => ({
  useRoute: () => routeState,
  useRouter: () => ({
    replace: routerReplace
  }),
  onBeforeRouteLeave: vi.fn()
}))

vi.mock('@/api/student/exam', () => ({
  getExamDetail: vi.fn(),
  getExamDraft: vi.fn(),
  saveExamDraft: vi.fn(),
  submitExam: vi.fn()
}))

vi.mock('@/stores/course', () => ({
  useCourseStore: () => ({
    courseId: 12
  })
}))

vi.mock('@/stores/user', () => ({
  useUserStore: () => ({
    userId: 7
  })
}))

vi.mock('@/api/student/learning', () => ({
  submitNodeExam: vi.fn()
}))

vi.mock('@/utils/feedback', () => ({
  appDialog: {
    confirm: vi.fn().mockResolvedValue(undefined)
  },
  appMessage: {
    error: vi.fn(),
    success: vi.fn(),
    warning: vi.fn()
  }
}))

type ExamTakingState = ReturnType<typeof useExamTaking>

interface MountedExamTaking {
  state: ExamTakingState
}

function flushPromises(): Promise<void> {
  return Promise.resolve().then(() => undefined)
}

function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason?: unknown) => void
  const promise = new Promise<T>((promiseResolve, promiseReject) => {
    resolve = promiseResolve
    reject = promiseReject
  })
  return { promise, resolve, reject }
}

const ExamTakingProbe = defineComponent({
  setup() {
    const state = useExamTaking()
    return { state }
  },
  template: '<div />'
})

describe('student/useExamTaking', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    routerReplace.mockReset()
    localStorage.clear()
    vi.mocked(getExamDetail).mockResolvedValue({
      exam_id: 77,
      title: '草稿取消测试',
      duration: 60,
      questions: [
        { question_id: 101, content: '第一题', type: 'single_choice', options: [{ label: 'A', content: 'A' }] }
      ]
    })
    vi.mocked(getExamDraft).mockResolvedValue({
      submitted: false,
      has_draft: false,
      answers: {}
    })
    vi.mocked(submitExam).mockResolvedValue({ feedback_report: { report_id: 9001 } })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.clearAllMocks()
    localStorage.clear()
  })

  it('aborts in-flight server draft sync before final submit', async () => {
    let draftSignal: AbortSignal | undefined
    vi.mocked(saveExamDraft).mockImplementation((_examId, _payload, config) => {
      draftSignal = config?.signal as AbortSignal | undefined
      return new Promise((_resolve, reject) => {
        draftSignal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
      })
    })
    const wrapper = mount(ExamTakingProbe)
    const state = (wrapper.vm as unknown as MountedExamTaking).state

    await flushPromises()
    await nextTick()
    state.currentAnswer.value = 'A'
    await nextTick()
    await vi.advanceTimersByTimeAsync(30000)

    expect(saveExamDraft).toHaveBeenCalledTimes(1)
    expect(draftSignal?.aborted).toBe(false)

    await state.submitExam()

    expect(draftSignal?.aborted).toBe(true)
    expect(submitExam).toHaveBeenCalledTimes(1)
    expect(saveExamDraft).toHaveBeenCalledTimes(1)

    wrapper.unmount()
  })

  it('serializes overlapping server draft syncs so the latest answers win', async () => {
    const firstDraft = deferred<{ answer_count: number; saved_at: string }>()
    const secondDraft = deferred<{ answer_count: number; saved_at: string }>()
    vi.mocked(getExamDetail).mockResolvedValue({
      exam_id: 77,
      title: '草稿并发测试',
      duration: 60,
      questions: [
        { question_id: 101, content: '第一题', type: 'single_choice', options: [{ label: 'A', content: 'A' }] },
        { question_id: 102, content: '第二题', type: 'single_choice', options: [{ label: 'B', content: 'B' }] }
      ]
    })
    vi.mocked(saveExamDraft)
      .mockReturnValueOnce(firstDraft.promise)
      .mockReturnValueOnce(secondDraft.promise)
    const wrapper = mount(ExamTakingProbe)
    const state = (wrapper.vm as unknown as MountedExamTaking).state

    await flushPromises()
    await nextTick()
    state.currentAnswer.value = 'A'
    await nextTick()
    await vi.advanceTimersByTimeAsync(30000)
    state.goToQuestion(1)
    state.currentAnswer.value = 'B'
    await nextTick()
    await vi.advanceTimersByTimeAsync(30000)

    expect(saveExamDraft).toHaveBeenCalledTimes(1)
    firstDraft.resolve({ answer_count: 1, saved_at: '2026-06-14T12:00:01+08:00' })
    await flushPromises()

    expect(saveExamDraft).toHaveBeenCalledTimes(2)
    expect(vi.mocked(saveExamDraft).mock.calls[1]?.[1]).toMatchObject({
      answers: {
        101: 'A',
        102: 'B'
      },
      current_index: 1
    })

    secondDraft.resolve({ answer_count: 2, saved_at: '2026-06-14T12:00:02+08:00' })
    await flushPromises()
    wrapper.unmount()
  })

  it('auto submits as soon as the countdown reaches zero', async () => {
    vi.mocked(getExamDetail).mockResolvedValue({
      exam_id: 77,
      title: '倒计时测试',
      duration: 1,
      questions: [
        { question_id: 101, content: '第一题', type: 'single_choice', options: [{ label: 'A', content: 'A' }] }
      ]
    })
    const wrapper = mount(ExamTakingProbe)

    await flushPromises()
    await nextTick()
    await vi.advanceTimersByTimeAsync(60000)
    await flushPromises()

    expect(appMessage.warning).toHaveBeenCalledWith('作答时间到，系统正在自动交卷...')
    expect(submitExam).toHaveBeenCalledTimes(1)
    expect(routerReplace).toHaveBeenCalledWith({
      name: 'FeedbackReport',
      params: { reportId: '9001' }
    })

    wrapper.unmount()
  })
})
