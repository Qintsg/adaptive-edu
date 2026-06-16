/**
 * 共用题目渲染组件类型。
 *
 * :Project: adaptive-edu
 * :File: questionRendererModels.ts
 * :Author: Qintsg
 * :Date: 2026-06-16
 */

export type QuestionAnswerValue = string | number | boolean | null | Array<string | number | boolean>

export interface QuestionRendererOption {
  value?: string | number | boolean
  label?: string
  content?: string
  text?: string
}

export type QuestionTagType = 'default' | 'info' | 'success' | 'warning' | 'error'
