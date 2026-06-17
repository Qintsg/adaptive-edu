/**
 * AI 长任务 WebSocket 状态机单测。
 *
 * :Project: adaptive-edu
 * :File: useAIStreamTask.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-17
 */
import { mount } from '@vue/test-utils'
import { defineComponent, h } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { createAIStreamTaskSocket } from '@/api/student/ai'
import { useAIStreamTask, type UseAIStreamTaskReturn } from '@/composables/useAIStreamTask'

vi.mock('@/api/student/ai', () => ({
  createAIStreamTaskSocket: vi.fn()
}))

class FakeTaskSocket {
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

function mountTask(): { task: UseAIStreamTaskReturn; wrapper: ReturnType<typeof mount> } {
  let task!: UseAIStreamTaskReturn
  const wrapper = mount(defineComponent({
    setup() {
      task = useAIStreamTask()
      return () => h('div')
    }
  }))
  return { task, wrapper }
}

describe('useAIStreamTask', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('通过 WebSocket 返回长任务结果并记录阶段', async () => {
    const socket = new FakeTaskSocket()
    vi.mocked(createAIStreamTaskSocket).mockReturnValue(socket as unknown as WebSocket)
    const { task, wrapper } = mountTask()

    const pending = task.runTask<{ ok: boolean }>({
      taskType: 'learning_package',
      params: { course_id: 1, target: 'Spark SQL' }
    })
    await socket.open()
    await socket.emit({ type: 'stage', task_id: 42, stage: 'profile', percent: 20, message: '读取画像' })
    await socket.emit({ type: 'progress', task_id: 42, stage: 'path', percent: 100, message: '完成路径建议' })
    await socket.emit({ type: 'result', task_id: 42, result: { ok: true } })
    await socket.emit({ type: 'done', task_id: 42, result: { ok: true }, message: 'AI 任务已完成' })
    const result = await pending

    expect(JSON.parse(socket.sentPayloads[0])).toEqual({
      task_type: 'learning_package',
      params: { course_id: 1, target: 'Spark SQL' }
    })
    expect(result.ok).toBe(true)
    expect(task.progress.value).toBe(100)
    expect(task.events.value).toHaveLength(2)
    expect(task.mode.value).toBe('websocket')
    expect(task.taskId.value).toBe(42)
    expect(task.isRunning.value).toBe(false)
    wrapper.unmount()
  })

  it('WebSocket 传输失败时切换 HTTP fallback', async () => {
    const socket = new FakeTaskSocket()
    const fallback = vi.fn().mockResolvedValue({ ok: true, mode: 'fallback' })
    vi.mocked(createAIStreamTaskSocket).mockReturnValue(socket as unknown as WebSocket)
    const { task, wrapper } = mountTask()

    const pending = task.runTask<{ ok: boolean; mode: string; ai_meta?: unknown }>({
      taskType: 'profile_analysis',
      params: { course_id: 2 },
      options: { fallback }
    })
    await socket.open()
    await socket.fail()
    const result = await pending

    expect(result).toEqual(expect.objectContaining({ ok: true, mode: 'fallback' }))
    expect(result.ai_meta).toEqual(expect.objectContaining({
      degraded: true,
      degradeReason: 'http_fallback'
    }))
    expect(fallback).toHaveBeenCalledWith({ course_id: 2 }, expect.objectContaining({
      signal: expect.any(AbortSignal)
    }))
    expect(task.mode.value).toBe('http_fallback')
    expect(task.progress.value).toBe(100)
    wrapper.unmount()
  })

  it('结构化业务错误会跳过 HTTP fallback', async () => {
    const socket = new FakeTaskSocket()
    const fallback = vi.fn().mockResolvedValue({ ok: true })
    vi.mocked(createAIStreamTaskSocket).mockReturnValue(socket as unknown as WebSocket)
    const { task, wrapper } = mountTask()

    const pending = task.runTask({
      taskType: 'path_planning',
      params: { course_id: 3 },
      options: { fallback }
    })
    await socket.open()
    await socket.emit({
      type: 'error',
      message: 'Neo4j 数据库不可用，相关 AI 图谱任务已停止',
      code: 503,
      error_code: 'NEO4J_UNAVAILABLE',
      error: { type: 'NEO4J_UNAVAILABLE' }
    })

    await expect(pending).rejects.toEqual(expect.objectContaining({
      message: expect.stringContaining('Neo4j 数据库不可用'),
      code: 503,
      error_code: 'NEO4J_UNAVAILABLE'
    }))
    expect(fallback).not.toHaveBeenCalled()
    expect(task.mode.value).toBe('error')
    wrapper.unmount()
  })

  it('服务端已接受任务后断线不会重复触发 HTTP fallback', async () => {
    const socket = new FakeTaskSocket()
    const fallback = vi.fn().mockResolvedValue({ ok: true })
    vi.mocked(createAIStreamTaskSocket).mockReturnValue(socket as unknown as WebSocket)
    const { task, wrapper } = mountTask()

    const pending = task.runTask({
      taskType: 'learning_package',
      params: { course_id: 4, target: 'Spark SQL' },
      options: { fallback }
    })
    await socket.open()
    await socket.emit({ type: 'start', task_id: 77, task_type: 'learning_package' })
    await socket.fail()

    await expect(pending).rejects.toEqual(expect.objectContaining({
      message: 'AI 任务连接中断，请稍后重试。'
    }))
    expect(task.taskId.value).toBe(77)
    expect(fallback).not.toHaveBeenCalled()
    expect(task.mode.value).toBe('error')
    wrapper.unmount()
  })
})
