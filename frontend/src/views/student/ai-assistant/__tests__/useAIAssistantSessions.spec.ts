/**
 * 学生端 AI 助手会话持久化单测。
 *
 * :Project: adaptive-edu
 * :File: useAIAssistantSessions.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-14
 */
import { mount } from '@vue/test-utils'
import { defineComponent, nextTick, ref } from 'vue'
import { beforeEach, describe, expect, it } from 'vitest'

import {
  buildAssistantSessionStorageKey,
  type AssistantPointSnapshot
} from '../assistantTypes'
import { useAIAssistantSessions } from '../useAIAssistantSessions'

interface SessionsProbeState {
  sessions: ReturnType<typeof useAIAssistantSessions>
}

function buildPointSnapshot(index: number): AssistantPointSnapshot {
  return {
    point_id: index,
    point_name: `知识点${index}`,
    chapter: `第${index}章`,
    description: `说明${index}`,
    mastery_rate: index / 100,
    prerequisites: index > 1
      ? [{ point_id: index - 1, point_name: `前置${index - 1}` }]
      : [],
    postrequisites: [{ point_id: index + 1, point_name: `后续${index + 1}` }]
  }
}

const SessionsProbe = defineComponent({
  setup() {
    const userId = ref<number | null>(7)
    const courseId = ref<number | null>(12)
    const sessions = useAIAssistantSessions({ userId, courseId })

    return {
      userId,
      courseId,
      sessions
    }
  },
  template: '<div />'
})

describe('views/student/ai-assistant/useAIAssistantSessions', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('会截断到最近 50 个会话并写回本地存储', () => {
    const wrapper = mount(SessionsProbe)
    const state = wrapper.vm as unknown as SessionsProbeState
    const storageKey = buildAssistantSessionStorageKey(7, 12)

    for (let index = 1; index <= 55; index += 1) {
      state.sessions.createNewSession(buildPointSnapshot(index))
    }
    state.sessions.persistNow()

    const savedPayload = JSON.parse(localStorage.getItem(storageKey) || '{}')
    expect(savedPayload.sessions).toHaveLength(50)
    expect(savedPayload.sessions[0].selectedPoint.point_id).toBe(55)
    expect(savedPayload.activeSessionId).toBe(savedPayload.sessions[0].id)

    wrapper.unmount()
  })

  it('会恢复会话并把未完成的流式消息收敛为 stopped', async () => {
    const storageKey = buildAssistantSessionStorageKey(7, 12)
    localStorage.setItem(storageKey, JSON.stringify({
      activeSessionId: 'session-1',
      sessions: [
        {
          id: 'session-1',
          title: '数组',
          createdAt: 1000,
          updatedAt: 2000,
          lastMode: 'graph_rag',
          selectedPoint: {
            point_id: 3,
            point_name: '数组',
            chapter: '第 1 章',
            description: '数组基础',
            mastery_rate: 0.5,
            prerequisites: [{ point_id: 1, point_name: '线性表' }],
            postrequisites: [{ point_id: 4, point_name: '栈' }]
          },
          messages: [
            {
              id: 'message-1',
              role: 'assistant',
              content: '正在生成',
              sources: [],
              matchedPoint: null,
              mode: 'graph_rag',
              queryModes: ['graph_tool_query'],
              keyPoints: ['数组'],
              streamed: false,
              status: 'streaming',
              createdAt: 1000,
              updatedAt: 1000,
              errorMessage: ''
            }
          ]
        }
      ]
    }))

    const wrapper = mount(SessionsProbe)
    const state = wrapper.vm as unknown as SessionsProbeState
    await nextTick()

    expect(state.sessions.isReady.value).toBe(true)
    expect(state.sessions.activeSessionId.value).toBe('session-1')
    expect(state.sessions.messages.value[0].status).toBe('stopped')
    expect(state.sessions.messages.value[0].errorMessage).toContain('页面已刷新')
    expect(state.sessions.activeSession.value?.selectedPoint?.prerequisites[0].point_name).toBe('线性表')
    expect(state.sessions.activeSession.value?.messages[0].status).toBe('stopped')

    wrapper.unmount()
  })
})
