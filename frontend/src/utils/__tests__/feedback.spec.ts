/**
 * 全局反馈桥单元测试。
 *
 * :Project: adaptive-edu
 * :File: feedback.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-13
 */
import { clearFeedbackApi, setFeedbackApi, showError, type FeedbackApiBridge } from '../feedback'

function createFeedbackApiBridge(): FeedbackApiBridge {
  return {
    message: {
      success: vi.fn(),
      error: vi.fn(),
      warning: vi.fn(),
      info: vi.fn()
    },
    dialog: {
      warning: vi.fn(),
      info: vi.fn()
    },
    notification: {
      success: vi.fn(),
      error: vi.fn(),
      warning: vi.fn(),
      info: vi.fn()
    },
    loadingBar: {
      start: vi.fn(),
      finish: vi.fn(),
      error: vi.fn()
    }
  }
}

describe('utils/feedback', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-06-13T00:00:00.000Z'))
    clearFeedbackApi()
  })

  afterEach(() => {
    clearFeedbackApi()
    vi.useRealTimers()
  })

  it('deduplicates same message within two seconds', () => {
    const feedbackApi = createFeedbackApiBridge()
    setFeedbackApi(feedbackApi)

    showError('网络错误')
    showError('网络错误')

    expect(feedbackApi.message.error).toHaveBeenCalledTimes(1)

    vi.advanceTimersByTime(2001)
    showError('网络错误')

    expect(feedbackApi.message.error).toHaveBeenCalledTimes(2)
  })

  it('deduplicates by message type and normalized content', () => {
    const feedbackApi = createFeedbackApiBridge()
    setFeedbackApi(feedbackApi)

    showError('  网络错误  ')
    showError('网络错误')
    showError('登录失败')

    expect(feedbackApi.message.error).toHaveBeenCalledTimes(2)
  })
})
