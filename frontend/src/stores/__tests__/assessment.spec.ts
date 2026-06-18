/**
 * 测评 store 单元测试。
 *
 * :Project: adaptive-edu
 * :File: assessment.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-13
 */
import { createPinia, setActivePinia } from 'pinia'

import { useAssessmentStore } from '../assessment'

const getAssessmentStatusMock = vi.hoisted(() => vi.fn())

vi.mock('@/api/student/assessment', () => ({
  getAssessmentStatus: getAssessmentStatusMock,
  getAbilityAssessment: vi.fn(),
  submitAbilityAssessment: vi.fn(),
  getHabitSurvey: vi.fn(),
  submitHabitSurvey: vi.fn(),
  getKnowledgeAssessment: vi.fn(),
  submitKnowledgeAssessment: vi.fn(),
  generateProfile: vi.fn()
}))

describe('stores/assessment', () => {
  beforeEach(() => {
    getAssessmentStatusMock.mockReset()
    setActivePinia(createPinia())
  })

  it('invalidates cached assessment status on course context changes', async () => {
    getAssessmentStatusMock
      .mockResolvedValueOnce({ knowledge_completed: false })
      .mockResolvedValueOnce({ knowledge_completed: true })
    const store = useAssessmentStore()

    await store.fetchStatus(1)
    store.invalidateStatusCache()
    await store.fetchStatus(1)

    expect(getAssessmentStatusMock).toHaveBeenCalledTimes(2)
    expect(store.status?.knowledge_completed).toBe(true)
  })
})
