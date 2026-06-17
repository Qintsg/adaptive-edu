/**
 * 管理端日志表格列定义。
 *
 * :Project: adaptive-edu
 * :File: logTableColumns.ts
 * :Author: Qintsg
 * :Date: 2026-06-17
 */
import { h } from 'vue'
import { NButton, NSpace, NTag, NText, type DataTableColumns } from 'naive-ui'

import {
  buildLogCopyPayload,
  type LogSeverity,
  type OperationLogRow
} from './logViewModels'

export interface LogTableColumnHandlers {
  openLogDetail: (row: OperationLogRow) => void
  copyLogContext: (content: string) => void
}

/**
 * 日志级别标签类型。
 *
 * :param severity: 视图级别。
 * :returns: Naive UI 标签类型。
 */
function getSeverityTagType(severity: LogSeverity): 'success' | 'warning' | 'error' {
  if (severity === 'error') return 'error'
  if (severity === 'warning') return 'warning'
  return 'success'
}

/**
 * 日志级别展示文本。
 *
 * :param severity: 视图级别。
 * :returns: 展示文案。
 */
function getSeverityLabel(severity: LogSeverity): string {
  if (severity === 'error') return 'ERROR'
  if (severity === 'warning') return 'WARNING'
  return 'INFO'
}

/**
 * 创建日志表格列定义。
 *
 * :param handlers: 行级动作处理器。
 * :returns: Naive DataTable 列定义。
 */
export function createLogTableColumns(handlers: LogTableColumnHandlers): DataTableColumns<OperationLogRow> {
  return [
    { title: '时间', key: 'createdAt', width: 180 },
    {
      title: '级别',
      key: 'severity',
      width: 100,
      align: 'center',
      render: row => h(NTag, { type: getSeverityTagType(row.severity), bordered: false }, {
        default: () => getSeverityLabel(row.severity)
      })
    },
    { title: '操作用户', key: 'usernameText', width: 120 },
    { title: '模块', key: 'moduleDisplayText', width: 140 },
    { title: '操作', key: 'actionTypeDisplayText', width: 130 },
    {
      title: '描述',
      key: 'descriptionText',
      minWidth: 280,
      ellipsis: { tooltip: true },
      render(row) {
        if (row.isSuccess || !row.errorMessageText) {
          return row.descriptionText
        }
        return h('span', { class: 'description-with-error' }, [
          row.descriptionText,
          h(NText, { type: 'error', depth: 2 }, {
            default: () => `（错误：${row.errorMessageText}）`
          })
        ])
      }
    },
    { title: '请求', key: 'requestPathText', width: 220, ellipsis: { tooltip: true } },
    { title: '响应码', key: 'responseStatusText', width: 100, align: 'center' },
    { title: 'IP 地址', key: 'ipAddressText', width: 140 },
    {
      title: '操作',
      key: 'actions',
      width: 150,
      fixed: 'right',
      render(row) {
        return h(NSpace, { size: 4 }, {
          default: () => [
            h(NButton, {
              size: 'small',
              text: true,
              type: 'primary',
              onClick: (event: MouseEvent) => {
                event.stopPropagation()
                handlers.openLogDetail(row)
              }
            }, { default: () => '详情' }),
            !row.isSuccess
              ? h(NButton, {
                size: 'small',
                text: true,
                type: 'error',
                onClick: (event: MouseEvent) => {
                  event.stopPropagation()
                  handlers.copyLogContext(buildLogCopyPayload(row.payload))
                }
              }, { default: () => '复制错误' })
              : null
          ]
        })
      }
    }
  ]
}
