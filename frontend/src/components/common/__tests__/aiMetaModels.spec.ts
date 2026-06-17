/**
 * AI 输出透明化模型单测。
 *
 * :Project: adaptive-edu
 * :File: aiMetaModels.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-17
 */
import { describe, expect, it } from 'vitest'

import {
  describeAIMeta,
  extractAIMeta,
  getAIMetaTagType,
  normalizeAIMeta
} from '../aiMetaModels'

describe('components/common/aiMetaModels', () => {
  it('规整后端 snake_case ai_meta 字段', () => {
    const meta = normalizeAIMeta({
      degraded: true,
      degrade_reason: 'rag_miss',
      source_count: 0,
      generated_at: '2026-06-17T00:00:00+08:00',
      label: '未命中课程内容'
    })

    expect(meta?.degraded).toBe(true)
    expect(meta?.degradeReason).toBe('rag_miss')
    expect(meta?.label).toBe('未命中课程内容')
    expect(getAIMetaTagType(meta)).toBe('warning')
    expect(describeAIMeta(meta)).toContain('课程证据')
  })

  it('能从业务载荷中提取元信息并保留证据数量', () => {
    const meta = extractAIMeta({
      answer: 'ok',
      ai_meta: {
        degraded: false,
        source_count: 3
      }
    })

    expect(meta?.sourceCount).toBe(3)
    expect(getAIMetaTagType(meta)).toBe('success')
    expect(describeAIMeta(meta)).toContain('3 条课程证据')
  })
})
