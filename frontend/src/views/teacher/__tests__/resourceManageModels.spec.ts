/**
 * 教师端资源管理模型单元测试。
 *
 * :Project: adaptive-edu
 * :File: resourceManageModels.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-16
 */
import { describe, expect, it } from 'vitest'

import {
  applyRagStatusToResources,
  buildUploadQueueItem,
  normalizeResourceRagStatusSummary,
  normalizeResourceRecord,
  updateUploadQueueItemStatus
} from '../resourceManageModels'

describe('views/teacher/resourceManageModels', () => {
  it('normalizes resource processing fields and applies RAG state', () => {
    const record = normalizeResourceRecord({
      resource_id: 7,
      title: 'HDFS 讲义',
      type: 'document',
      processing_status: 'ready',
      processing_message: '解析完成',
      points: [{ id: 3, name: 'HDFS' }]
    })
    const ragSummary = normalizeResourceRagStatusSummary({
      course_id: 1,
      state: 'stale',
      document_count: 4,
      resource_count: 2,
      resource_indexed_count: 1,
      stale_reason: '存在未进入索引的资源',
      resources: [
        {
          resource_id: 7,
          state: 'stale',
          reason: '资源晚于索引更新时间'
        }
      ]
    })

    const [mergedRecord] = applyRagStatusToResources([record], ragSummary)

    expect(mergedRecord.processingStatus).toBe('ready')
    expect(mergedRecord.pointNameText).toBe('HDFS')
    expect(mergedRecord.ragLabel).toBe('待刷新')
    expect(mergedRecord.ragReason).toBe('资源晚于索引更新时间')
    expect(ragSummary.stateLabel).toBe('待刷新')
  })

  it('builds upload queue item and clamps progress status', () => {
    const file = new File(['demo'], 'lesson.pdf', {
      type: 'application/pdf',
      lastModified: 100
    })

    const queueItem = buildUploadQueueItem(file, 'document', '12')
    const failedItem = updateUploadQueueItemStatus(queueItem, 'failed', 146, '网络中断')

    expect(queueItem.titleText).toBe('lesson')
    expect(queueItem.statusLabel).toBe('等待上传')
    expect(failedItem.progressPercent).toBe(100)
    expect(failedItem.statusLabel).toBe('上传失败')
    expect(failedItem.errorMessage).toBe('网络中断')
  })
})
