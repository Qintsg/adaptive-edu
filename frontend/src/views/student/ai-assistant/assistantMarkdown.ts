/**
 * 学生端 AI 助手 Markdown 渲染扩展。
 *
 * :Project: adaptive-edu
 * :File: assistantMarkdown.ts
 * :Author: Qintsg
 * :Date: 2026-06-14
 */
import { renderMarkdown } from '@/utils/markdown'

/**
 * 将 Markdown 渲染为 AI 助手专用 HTML，自动为代码块加复制按钮。
 *
 * :param text: Markdown 文本。
 * :returns: 可安全渲染的 HTML。
 */
export function renderAssistantMarkdown(text: string): string {
  const html = renderMarkdown(text)
  if (!html || typeof DOMParser === 'undefined') {
    return html
  }

  const parser = new DOMParser()
  const documentFragment = parser.parseFromString(`<div class="assistant-markdown-root">${html}</div>`, 'text/html')
  const root = documentFragment.querySelector('.assistant-markdown-root')
  if (!root) {
    return html
  }

  root.querySelectorAll('pre').forEach((preElement) => {
    if (preElement.parentElement?.classList.contains('assistant-markdown__code-block')) {
      return
    }

    const wrapper = documentFragment.createElement('div')
    wrapper.className = 'assistant-markdown__code-block'

    const button = documentFragment.createElement('button')
    button.type = 'button'
    button.className = 'assistant-markdown__code-copy'
    button.setAttribute('aria-label', '复制代码块')
    button.textContent = '复制'

    preElement.replaceWith(wrapper)
    wrapper.append(button, preElement)
  })

  return root.innerHTML
}
