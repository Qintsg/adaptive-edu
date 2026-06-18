/**
 * 测评作答会话单元测试。
 *
 * :Project: adaptive-edu
 * :File: useAssessmentSession.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-13
 */
import { computed, defineComponent, nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'

import { useAssessmentSession, type AssessmentQuestionBase } from '../useAssessmentSession'

vi.mock('vue-router', () => ({
  onBeforeRouteLeave: vi.fn()
}))

interface Question extends AssessmentQuestionBase {
  title: string
}

interface SessionProbeState {
  session: ReturnType<typeof useAssessmentSession<Question>>
}

const SessionProbe = defineComponent({
  setup() {
    const questions = ref<Question[]>([
      { id: 1, title: '第一题' },
      { id: 2, title: '第二题' }
    ])
    const assessmentId = ref<number | string | null>(8)
    const session = useAssessmentSession({
      scope: 'ability',
      userId: computed(() => 7),
      courseId: computed(() => 12),
      assessmentId,
      questions,
      defaultAnswerForQuestion: () => '',
      isAnswerFilled: (answer) => String(answer ?? '').trim().length > 0
    })
    session.initializeAnswers()
    void session.promptRestoreDraft()
    return { session }
  },
  template: '<div />'
})

describe('views/student/assessment/useAssessmentSession', () => {
  beforeEach(() => {
    localStorage.clear()
    Object.defineProperty(window, 'confirm', {
      configurable: true,
      writable: true,
      value: vi.fn().mockReturnValue(true)
    })
  })

  it('restores an existing draft before autosave starts', async () => {
    localStorage.setItem('adaptiveedu_answer_draft:ability:7:12:8', JSON.stringify({
      answers: ['A', 'B'],
      currentIndex: 1,
      markedQuestionIds: [2],
      updatedAt: 1000
    }))

    const wrapper = mount(SessionProbe)
    const state = wrapper.vm as unknown as SessionProbeState
    await nextTick()
    await nextTick()

    expect(state.session.answers.value).toEqual(['A', 'B'])
    expect(state.session.currentIndex.value).toBe(1)
    expect(state.session.navigationItems.value[1].marked).toBe(true)
  })

  it('saves answers and marked state into draft storage', async () => {
    const wrapper = mount(SessionProbe)
    const state = wrapper.vm as unknown as SessionProbeState

    state.session.currentAnswer.value = 'C'
    state.session.toggleCurrentMark()
    await nextTick()

    const saved = JSON.parse(localStorage.getItem('adaptiveedu_answer_draft:ability:7:12:8') || '{}')
    expect(saved.answers[0]).toBe('C')
    expect(saved.markedQuestionIds).toEqual(['1'])
    expect(state.session.answeredCount.value).toBe(1)
  })
})
