/**
 * Markdown 渲染单元测试。
 *
 * :Project: adaptive-edu
 * :File: markdown.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import { marked } from 'marked'

import { renderMarkdown, renderMarkdownInline } from '../markdown'

describe('utils/markdown', () => {
  it('renders block markdown to html', () => {
    expect(renderMarkdown('**重点**')).toContain('<strong>重点</strong>')
  })

  it('renders inline markdown without paragraph wrapper', () => {
    const html = renderMarkdownInline('`code`')
    expect(html).toContain('<code>code</code>')
    expect(html).not.toContain('<p>')
  })

  it('returns empty string for empty input', () => {
    expect(renderMarkdown('')).toBe('')
    expect(renderMarkdownInline('')).toBe('')
  })

  it('falls back to newline conversion when block parsing throws', () => {
    const parseSpy = vi.spyOn(marked, 'parse').mockImplementationOnce(() => {
      throw new Error('parse failed')
    })
    expect(renderMarkdown('第一行\n第二行')).toBe('第一行<br>第二行')
    parseSpy.mockRestore()
  })

  it('falls back to raw text when inline parsing throws', () => {
    const parseInlineSpy = vi.spyOn(marked, 'parseInline').mockImplementationOnce(() => {
      throw new Error('parse failed')
    })
    expect(renderMarkdownInline('**重点**')).toBe('**重点**')
    parseInlineSpy.mockRestore()
  })

  it('removes executable html from block markdown', () => {
    const html = renderMarkdown('[链接](javascript:alert(1))<img src=x onerror="alert(1)"><script>alert(1)</script>')
    expect(html).not.toContain('javascript:')
    expect(html).not.toContain('onerror')
    expect(html).not.toContain('<script')
    expect(html).toContain('<a')
  })

  it('removes executable html from inline markdown', () => {
    const html = renderMarkdownInline('<span onclick="alert(1)">文本</span><img src=x onerror="alert(1)">')
    expect(html).not.toContain('onclick')
    expect(html).not.toContain('onerror')
    expect(html).not.toContain('<img')
    expect(html).toContain('文本')
  })
})
