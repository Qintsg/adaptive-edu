/**
 * AI 助手 Markdown 渲染测试。
 *
 * :Project: adaptive-edu
 * :File: assistantMarkdown.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-18
 */
import { describe, expect, it } from 'vitest'

import { renderAssistantMarkdown } from '../assistantMarkdown'

describe('views/student/ai-assistant/assistantMarkdown', () => {
  it('adds copy buttons to code blocks', () => {
    const html = renderAssistantMarkdown('```ts\nconst answer = 42\n```')

    expect(html).toContain('assistant-markdown__code-block')
    expect(html).toContain('assistant-markdown__code-copy')
    expect(html).toContain('const answer = 42')
  })

  it('keeps markdown output sanitized for unsafe html and links', () => {
    const html = renderAssistantMarkdown('<img src=x onerror=alert(1)>[bad](javascript:alert(1))')

    expect(html).not.toContain('<img')
    expect(html).not.toContain('onerror')
    expect(html).not.toContain('javascript:')
  })
})
