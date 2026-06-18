/**
 * 学生 AI 流式状态机单测。
 *
 * :Project: adaptive-edu
 * :File: useStudentAIStream.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import { mount } from '@vue/test-utils'
import { defineComponent, h, ref, type Ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { aiChat, createStudentAIChatSocket } from '@/api/student/ai'
import {
  createAssistantMessage,
  useStudentAIStream,
  type StudentAIMessage,
  type UseStudentAIStreamReturn
} from '@/composables/useStudentAIStream'

vi.mock('@/api/student/ai', () => ({
  aiChat: vi.fn(),
  createStudentAIChatSocket: vi.fn()
}))

class FakeStudentSocket {
  onopen: (() => void | Promise<void>) | null = null
  onmessage: ((event: MessageEvent<string>) => void | Promise<void>) | null = null
  onerror: ((event: Event) => void | Promise<void>) | null = null
  onclose: ((event: CloseEvent) => void | Promise<void>) | null = null
  sentPayloads: string[] = []
  close = vi.fn(() => {
    void this.onclose?.({ reason: '' } as CloseEvent)
  })

  send(payload: string): void {
    this.sentPayloads.push(payload)
  }

  async open(): Promise<void> {
    await this.onopen?.()
  }

  async emit(payload: unknown): Promise<void> {
    await this.onmessage?.({ data: JSON.stringify(payload) } as MessageEvent<string>)
  }

  async fail(): Promise<void> {
    await this.onerror?.(new Event('error'))
  }
}

interface MountedStream {
  stream: UseStudentAIStreamReturn
  messages: Ref<StudentAIMessage[]>
  wrapper: ReturnType<typeof mount>
}

function mountStream(): MountedStream {
  let stream!: UseStudentAIStreamReturn
  const messages = ref<StudentAIMessage[]>([])
  const wrapper = mount(defineComponent({
    setup() {
      stream = useStudentAIStream({ messages })
      return () => h('div')
    }
  }))
  return { stream, messages, wrapper }
}

describe('useStudentAIStream', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('累积 chunk 到助手消息', async () => {
    const socket = new FakeStudentSocket()
    vi.mocked(createStudentAIChatSocket).mockReturnValue(socket as unknown as WebSocket)
    const { stream, wrapper } = mountStream()
    const assistantMessage = createAssistantMessage()

    const pending = stream.sendStreamMessage({ question: '什么是图谱？', assistantMessage })
    await socket.open()
    await socket.emit({ type: 'chunk', content: '知识' })
    await socket.emit({ type: 'chunk', content: '图谱' })
    await socket.emit({ type: 'done', sources: [], streamed: true })
    await pending

    expect(assistantMessage.content).toBe('知识图谱')
    expect(assistantMessage.streamed).toBe(true)
    expect(stream.loading.value).toBe(false)
    wrapper.unmount()
  })

  it('done reply 会覆盖累积内容并更新模式', async () => {
    const socket = new FakeStudentSocket()
    vi.mocked(createStudentAIChatSocket).mockReturnValue(socket as unknown as WebSocket)
    const { stream, wrapper } = mountStream()
    const assistantMessage = createAssistantMessage()

    const pending = stream.sendStreamMessage({ question: '解释节点', assistantMessage })
    await socket.open()
    await socket.emit({ type: 'chunk', content: '旧内容' })
    await socket.emit({
      type: 'done',
      reply: '最终回复',
      mode: 'graph_rag',
      query_modes: ['graph'],
      key_points: ['节点'],
      ai_meta: {
        degraded: false,
        source_count: 1,
        label: 'AI 输出已标注来源'
      },
      sources: [{ title: '课程资料' }],
      matched_point: { point_id: 1 },
      streamed: true
    })
    await pending

    expect(assistantMessage.content).toBe('最终回复')
    expect(assistantMessage.mode).toBe('graph_rag')
    expect(assistantMessage.sources).toHaveLength(1)
    expect(assistantMessage.aiMeta?.sourceCount).toBe(1)
    expect(stream.lastMode.value).toBe('graph_rag')
    wrapper.unmount()
  })

  it('WebSocket 失败时走 HTTP fallback', async () => {
    const socket = new FakeStudentSocket()
    vi.mocked(createStudentAIChatSocket).mockReturnValue(socket as unknown as WebSocket)
    vi.mocked(aiChat).mockResolvedValue({
      reply: 'HTTP 回复',
      mode: 'llm_fallback',
      sources: [],
      ai_meta: {
        degraded: true,
        degrade_reason: 'rag_miss',
        source_count: 0,
        label: '课程证据不足'
      }
    })
    const { stream, wrapper } = mountStream()
    const assistantMessage = createAssistantMessage()

    const pending = stream.sendStreamMessage({ question: '网络失败怎么办？', assistantMessage })
    await socket.open()
    await socket.fail()
    await pending

    const [fallbackPayload, fallbackConfig] = vi.mocked(aiChat).mock.calls[0]
    expect(fallbackPayload).toEqual(expect.objectContaining({
      question: '网络失败怎么办？',
      message: '网络失败怎么办？',
      history: []
    }))
    expect(fallbackConfig).toEqual(expect.objectContaining({
      signal: expect.any(AbortSignal)
    }))
    expect(assistantMessage.content).toBe('HTTP 回复')
    expect(assistantMessage.mode).toBe('llm_fallback')
    expect(assistantMessage.aiMeta?.degradeReason).toBe('rag_miss')
    wrapper.unmount()
  })

  it('WebSocket 结构化业务错误会保留错误码并跳过 HTTP fallback', async () => {
    const socket = new FakeStudentSocket()
    const onError = vi.fn()
    vi.mocked(createStudentAIChatSocket).mockReturnValue(socket as unknown as WebSocket)
    const { stream, wrapper } = mountStream()
    const assistantMessage = createAssistantMessage()

    const pending = stream.sendStreamMessage({
      question: '图谱不可用怎么办？',
      assistantMessage,
      onError
    })
    await socket.open()
    await socket.emit({
      type: 'error',
      message: 'Neo4j 数据库不可用，知识图谱问答暂时不可用',
      code: 503,
      error_code: 'NEO4J_UNAVAILABLE',
      error: { type: 'NEO4J_UNAVAILABLE' }
    })
    await pending

    expect(aiChat).not.toHaveBeenCalled()
    expect(assistantMessage.status).toBe('error')
    expect(assistantMessage.errorMessage).toContain('Neo4j 数据库不可用')
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({
      type: 'error',
      message: expect.stringContaining('Neo4j 数据库不可用'),
      error_code: 'NEO4J_UNAVAILABLE',
      code: 503
    }))
    wrapper.unmount()
  })

  it('手动停止会保留已收到的内容并关闭 WebSocket', async () => {
    const socket = new FakeStudentSocket()
    vi.mocked(createStudentAIChatSocket).mockReturnValue(socket as unknown as WebSocket)
    const { stream, wrapper } = mountStream()
    const assistantMessage = createAssistantMessage()

    const pending = stream.sendStreamMessage({ question: '请继续', assistantMessage })
    await socket.open()
    await socket.emit({ type: 'chunk', content: '半截回答' })

    const stoppedMessage = stream.stopGeneration('已停止生成')
    await pending

    expect(stoppedMessage).toBeTruthy()
    expect(stoppedMessage?.status).toBe('stopped')
    expect(socket.close).toHaveBeenCalled()
    expect(assistantMessage.content).toBe('半截回答')
    expect(assistantMessage.status).toBe('stopped')
    expect(stream.loading.value).toBe(false)
    wrapper.unmount()
  })

  it('WebSocket 中途关闭会把已有内容收敛为 stopped', async () => {
    const socket = new FakeStudentSocket()
    vi.mocked(createStudentAIChatSocket).mockReturnValue(socket as unknown as WebSocket)
    const { stream, wrapper } = mountStream()
    const assistantMessage = createAssistantMessage()

    const pending = stream.sendStreamMessage({ question: '中途断开怎么办？', assistantMessage })
    await socket.open()
    await socket.emit({ type: 'chunk', content: '半截回答' })
    socket.close()
    await pending

    expect(assistantMessage.content).toBe('半截回答')
    expect(assistantMessage.status).toBe('stopped')
    expect(assistantMessage.errorMessage).toContain('连接已中断')
    expect(stream.loading.value).toBe(false)
    wrapper.unmount()
  })

  it('HTTP fallback 可被手动停止并中止请求', async () => {
    vi.mocked(createStudentAIChatSocket).mockImplementation(() => {
      throw new Error('socket-unavailable')
    })

    let aborted = false
    vi.mocked(aiChat).mockImplementation((_payload, config) => {
      const abortSignal = (config as { signal?: AbortSignal } | undefined)?.signal
      return new Promise((_resolve, reject) => {
        abortSignal?.addEventListener('abort', () => {
          aborted = true
          reject(new Error('aborted'))
        })
      })
    })

    const { stream, wrapper } = mountStream()
    const assistantMessage = createAssistantMessage()

    const pending = stream.sendStreamMessage({ question: 'HTTP fallback', assistantMessage })
    await Promise.resolve()
    stream.stopGeneration('已停止生成')
    await pending

    expect(aborted).toBe(true)
    expect(assistantMessage.status).toBe('stopped')
    expect(stream.loading.value).toBe(false)
    wrapper.unmount()
  })
})
