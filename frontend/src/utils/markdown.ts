/**
 * Markdown 渲染工具。
 *
 * :Project: adaptive-edu
 * :File: markdown.ts
 * :Author: Qintsg
 * :Date: 2026-06-13
 */
import { marked } from 'marked'

// 配置 marked
marked.setOptions({
  breaks: true,
  gfm: true
})

const ALLOWED_TAGS = new Set([
  'A',
  'B',
  'BLOCKQUOTE',
  'BR',
  'CODE',
  'DEL',
  'EM',
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6',
  'HR',
  'I',
  'LI',
  'OL',
  'P',
  'PRE',
  'S',
  'SPAN',
  'STRONG',
  'TABLE',
  'TBODY',
  'TD',
  'TH',
  'THEAD',
  'TR',
  'UL'
])

const GLOBAL_ALLOWED_ATTRIBUTES = new Set(['class'])
const ALLOWED_URI_PROTOCOLS = new Set(['http:', 'https:', 'mailto:'])

/*
 * P3-6 v-html 白名单（2026-06-13 grep）：
 * - components/agent/GeneratedResourceCard.vue：renderMarkdown(resource.content)
 * - views/student/AIAssistantView.vue：renderMarkdown(messageItem.content)
 * - views/student/TaskLearningView.vue：renderMarkdown(nodeIntro.introductionText) / formatMessage(renderMarkdown)
 * - views/student/AssessmentKnowledgeView.vue：renderMarkdownInline(displayTitle)
 * 新增 v-html 出口必须先经过 renderMarkdown 或 renderMarkdownInline。
 */

/**
 * HTML 转义，供 DOMParser 不可用或 markdown 解析失败时兜底。
 *
 * :param text: 原始文本。
 * :returns: 已转义文本。
 */
function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/**
 * 判断链接是否允许保留。
 *
 * :param rawUrl: 原始链接。
 * :returns: 安全链接返回 true。
 */
function isSafeUrl(rawUrl: string): boolean {
  const trimmedUrl = rawUrl.trim()
  if (!trimmedUrl) return false
  if (trimmedUrl.startsWith('#') || trimmedUrl.startsWith('/') || trimmedUrl.startsWith('./') || trimmedUrl.startsWith('../')) {
    return true
  }

  try {
    const parsedUrl = new URL(trimmedUrl, window.location.origin)
    return ALLOWED_URI_PROTOCOLS.has(parsedUrl.protocol)
  } catch {
    return false
  }
}

/**
 * 判断元素属性是否允许保留。
 *
 * :param elementName: 元素名。
 * :param attributeName: 属性名。
 * :param attributeValue: 属性值。
 * :returns: 可保留返回 true。
 */
function isAllowedAttribute(elementName: string, attributeName: string, attributeValue: string): boolean {
  const normalizedName = attributeName.toLowerCase()
  if (normalizedName.startsWith('on')) return false
  if (GLOBAL_ALLOWED_ATTRIBUTES.has(normalizedName)) return true
  if (elementName === 'A' && normalizedName === 'href') return isSafeUrl(attributeValue)
  if (elementName === 'A' && normalizedName === 'title') return true
  if (elementName === 'CODE' && normalizedName === 'class') return true
  return false
}

/**
 * 清理不可信 HTML，仅保留 Markdown 展示需要的安全标签与属性。
 *
 * :param html: 待清理 HTML。
 * :returns: 安全 HTML。
 */
function sanitizeHtml(html: string): string {
  if (typeof DOMParser === 'undefined') return escapeHtml(html)

  const parser = new DOMParser()
  const documentFragment = parser.parseFromString(`<template>${html}</template>`, 'text/html')
  const template = documentFragment.querySelector('template')
  const root = template?.content ?? documentFragment.body

  const sanitizeNode = (node: Node): void => {
    Array.from(node.childNodes).forEach((childNode) => {
      if (childNode.nodeType === Node.COMMENT_NODE) {
        childNode.remove()
        return
      }

      if (childNode.nodeType !== Node.ELEMENT_NODE) {
        return
      }

      const element = childNode as HTMLElement
      if (!ALLOWED_TAGS.has(element.tagName)) {
        const textNode = documentFragment.createTextNode(element.textContent ?? '')
        element.replaceWith(textNode)
        return
      }

      Array.from(element.attributes).forEach((attribute) => {
        if (!isAllowedAttribute(element.tagName, attribute.name, attribute.value)) {
          element.removeAttribute(attribute.name)
        }
      })

      if (element.tagName === 'A') {
        element.setAttribute('rel', 'noopener noreferrer')
        element.setAttribute('target', '_blank')
      }

      sanitizeNode(element)
    })
  }

  sanitizeNode(root)
  if (template) return template.innerHTML

  const container = documentFragment.createElement('div')
  container.append(...Array.from(root.childNodes).map((childNode) => childNode.cloneNode(true)))
  return container.innerHTML
}

/**
 * 将 Markdown 文本渲染为安全 HTML。
 *
 * :param text: Markdown 文本。
 * :returns: 渲染并净化后的 HTML。
 */
export function renderMarkdown(text: string): string {
  if (!text) return ''
  try {
    return sanitizeHtml(String(marked.parse(text)))
  } catch {
    return escapeHtml(text).replace(/\n/g, '<br>')
  }
}

/**
 * 将 Markdown 文本渲染为安全内联 HTML（不包裹 p 标签）。
 *
 * :param text: Markdown 文本。
 * :returns: 渲染并净化后的内联 HTML。
 */
export function renderMarkdownInline(text: string): string {
  if (!text) return ''
  try {
    return sanitizeHtml(String(marked.parseInline(text)))
  } catch {
    return escapeHtml(text)
  }
}
