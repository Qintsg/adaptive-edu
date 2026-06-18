/**
 * 答题草稿 composable 单元测试。
 *
 * :Project: adaptive-edu
 * :File: useAnswerDraft.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-13
 */
import { defineComponent, nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'

import { useAnswerDraft, type AnswerDraftIdentity, type AnswerDraftValue } from '../useAnswerDraft'

interface DraftProbeState {
  answers: AnswerDraftValue[]
  currentIndex: number
  identity: AnswerDraftIdentity
  markedQuestionIds: Array<number | string>
  draft: ReturnType<typeof useAnswerDraft>
}

const DraftProbe = defineComponent({
  setup() {
    const identity = ref<AnswerDraftIdentity>({
      scope: 'knowledge',
      userId: 7,
      courseId: 12,
      assessmentId: 99
    })
    const answers = ref<AnswerDraftValue[]>(['A', ''])
    const currentIndex = ref(0)
    const markedQuestionIds = ref<Array<number | string>>([])
    const draft = useAnswerDraft({ identity, answers, currentIndex, markedQuestionIds })

    return {
      answers,
      currentIndex,
      identity,
      markedQuestionIds,
      draft
    }
  },
  template: '<div />'
})

describe('composables/useAnswerDraft', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('builds a draft key from user, course and assessment dimensions', () => {
    const wrapper = mount(DraftProbe)
    const state = wrapper.vm as unknown as DraftProbeState

    expect(state.draft.draftKey.value).toBe('adaptiveedu_answer_draft:knowledge:7:12:99')
  })

  it('restores and clears a saved draft', async () => {
    const key = 'adaptiveedu_answer_draft:knowledge:7:12:99'
    localStorage.setItem(key, JSON.stringify({
      answers: ['B', 'C'],
      currentIndex: 1,
      markedQuestionIds: [12],
      updatedAt: 1000
    }))
    const wrapper = mount(DraftProbe)
    const state = wrapper.vm as unknown as DraftProbeState

    expect(state.draft.hasDraft.value).toBe(true)
    expect(state.draft.restoreDraft()).toBe(true)
    await nextTick()

    expect(state.answers).toEqual(['B', 'C'])
    expect(state.currentIndex).toBe(1)
    expect(state.markedQuestionIds).toEqual([12])

    state.draft.clearDraft()
    expect(localStorage.getItem(key)).toBeNull()
  })

  it('saves answer updates after autosave is enabled', async () => {
    const wrapper = mount(DraftProbe)
    const state = wrapper.vm as unknown as DraftProbeState

    state.draft.enableAutosave()
    expect(localStorage.getItem(state.draft.draftKey.value)).toBeNull()

    state.answers[1] = 'D'
    state.currentIndex = 1
    state.markedQuestionIds = ['q2']
    await nextTick()

    const saved = JSON.parse(localStorage.getItem(state.draft.draftKey.value) || '{}')
    expect(saved.answers).toEqual(['A', 'D'])
    expect(saved.currentIndex).toBe(1)
    expect(saved.markedQuestionIds).toEqual(['q2'])
    expect(saved.updatedAt).toBeGreaterThan(0)
  })
})
