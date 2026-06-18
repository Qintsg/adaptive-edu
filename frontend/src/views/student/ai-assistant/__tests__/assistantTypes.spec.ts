/**
 * 学生端 AI 助手类型归一化单测。
 *
 * :Project: adaptive-edu
 * :File: assistantTypes.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-14
 */
import { describe, expect, it } from 'vitest'

import {
  humanizeAssistantMode,
  isAssistantModeDegraded,
  normalizeAssistantMessage,
  normalizeAssistantPointSnapshot,
  normalizeAssistantSourceItem
} from '../assistantTypes'

describe('views/student/ai-assistant/assistantTypes', () => {
  it('不会把只有名称没有 ID 的知识点伪装成快照', () => {
    expect(normalizeAssistantPointSnapshot({
      point_name: '只有名称'
    })).toBeNull()
  })

  it('会拒绝不安全的来源链接并保留安全链接', () => {
    expect(normalizeAssistantSourceItem({
      title: '恶意链接',
      url: 'javascript:alert(1)'
    }, 0)?.url).toBe('')

    expect(normalizeAssistantSourceItem({
      title: '课程资料',
      url: '/docs/course'
    }, 1)?.url).toBe('/docs/course')

    expect(normalizeAssistantSourceItem({
      title: '外部资料',
      url: 'https://example.com/article'
    }, 2)?.url).toBe('https://example.com/article')
  })

  it('会把 ai_meta 规整进会话消息', () => {
    const message = normalizeAssistantMessage({
      role: 'assistant',
      content: '通用回答',
      ai_meta: {
        degraded: true,
        degrade_reason: 'rag_miss',
        source_count: 0,
        label: '课程证据不足'
      }
    })

    expect(message?.aiMeta?.degraded).toBe(true)
    expect(message?.aiMeta?.degradeReason).toBe('rag_miss')
  })

  it('会把 Neo4j GraphRAG 模式识别为图谱能力而不是降级', () => {
    expect(humanizeAssistantMode('neo4j_graphrag_tools')).toBe('Neo4j 图谱证据')
    expect(isAssistantModeDegraded('neo4j_graphrag_tools')).toBe(false)
  })
})
