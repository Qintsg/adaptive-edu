/**
 * AI 助手消息气泡测试。
 *
 * :Project: adaptive-edu
 * :File: AIAssistantMessageBubble.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-18
 */
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import AIAssistantMessageBubble from '../AIAssistantMessageBubble.vue'
import type { AssistantSessionMessage } from '../assistantTypes'

const SlotStub = {
  template: '<span><slot /><slot name="trigger" /></span>'
}

const ButtonStub = {
  emits: ['click'],
  template: '<button @click="$emit(\'click\')"><slot /><slot name="icon" /></button>'
}

function buildMessage(patch: Partial<AssistantSessionMessage>): AssistantSessionMessage {
  return {
    id: 'message-1',
    role: 'assistant',
    content: '回答内容',
    sources: [],
    matchedPoint: null,
    mode: '',
    queryModes: [],
    keyPoints: [],
    aiMeta: null,
    streamed: false,
    status: 'done',
    createdAt: 1000,
    updatedAt: 1000,
    errorMessage: '',
    ...patch
  }
}

function mountBubble(message: AssistantSessionMessage) {
  return mount(AIAssistantMessageBubble, {
    props: {
      index: 0,
      isLatest: true,
      message
    },
    global: {
      stubs: {
        AIMetaBadge: SlotStub,
        AppIcon: SlotStub,
        'n-button': ButtonStub,
        'n-tag': SlotStub,
        'n-tooltip': SlotStub
      }
    }
  })
}

describe('views/student/ai-assistant/AIAssistantMessageBubble', () => {
  it('does not render assistant mode tags on user messages', () => {
    const wrapper = mountBubble(buildMessage({
      role: 'user',
      content: '什么是 HDFS？'
    }))

    expect(wrapper.text()).toContain('我')
    expect(wrapper.text()).not.toContain('待定')
  })

  it('shows matched point without rendering an empty sources panel', () => {
    const wrapper = mountBubble(buildMessage({
      matchedPoint: {
        point_id: 5,
        point_name: 'HDFS',
        chapter: '',
        description: '',
        mastery_rate: 0,
        prerequisites: [],
        postrequisites: []
      }
    }))

    expect(wrapper.find('.assistant-message__point').exists()).toBe(true)
    expect(wrapper.find('.assistant-message__sources').exists()).toBe(false)
  })
})
