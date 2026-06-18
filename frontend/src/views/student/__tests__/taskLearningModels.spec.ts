/**
 * 任务学习视图模型测试。
 *
 * :Project: adaptive-edu
 * :File: taskLearningModels.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-18
 */
import { describe, expect, it } from 'vitest'

import {
  buildStageTestAnswers,
  formatStageAnswer,
  isEmptyStageAnswer,
  normalizeResourcePayload,
  normalizeStageQuestionPayload,
  normalizeStageTestResultPayload,
  normalizeTaskPayload
} from '../taskLearningModels'

describe('taskLearningModels', () => {
  it('normalizes task and resource payloads', () => {
    const task = normalizeTaskPayload({
      node_id: 12,
      node_title: 'HDFS 导学',
      goal: '理解 HDFS 存储结构',
      knowledge_point_id: 5
    }, 0, null)
    const resource = normalizeResourcePayload({
      resource_id: 7,
      title: 'HDFS 视频',
      type: 'video',
      url: '/media/hdfs.mp4',
      duration: 125,
      completed: 0,
      required: false,
      source: '课程资料'
    })

    expect(task).toMatchObject({
      taskId: '12',
      titleText: 'HDFS 导学',
      knowledgePointId: 5
    })
    expect(resource).toMatchObject({
      resourceId: '7',
      resourceType: 'video',
      durationText: '2分钟',
      isCompleted: false,
      isRequired: false,
      isServerHosted: true,
      sourceText: '课程资料'
    })
  })

  it('builds stage answers and formats mixed answer payloads', () => {
    const singleQuestion = normalizeStageQuestionPayload({
      id: 1,
      content: 'HDFS 默认副本数是？',
      question_type: 'single_choice',
      options: [{ key: 'A', value: '3' }]
    })
    const multipleQuestion = normalizeStageQuestionPayload({
      id: 2,
      content: '哪些属于 HDFS 角色？',
      question_type: 'multiple_choice',
      options: [{ key: 'A', value: 'NameNode' }, { key: 'B', value: 'DataNode' }]
    })
    const answers = buildStageTestAnswers([singleQuestion, multipleQuestion])

    expect(answers).toEqual({ 1: '', 2: [] })
    expect(isEmptyStageAnswer(answers[1])).toBe(true)
    expect(isEmptyStageAnswer(['A'])).toBe(false)
    expect(formatStageAnswer({ answers: ['A', 'B'] })).toBe('A、B')
  })

  it('normalizes stage test result with feedback and mastery changes', () => {
    const result = normalizeStageTestResultPayload({
      score: 72,
      total_score: 100,
      passed: true,
      pass_threshold: 60,
      correct_count: 3,
      total_count: 4,
      accuracy: 75,
      mastery_changes: [
        {
          knowledge_point_id: 5,
          knowledge_point_name: 'HDFS',
          mastery_before: 0.3,
          mastery_after: 0.7
        }
      ],
      feedback_report: {
        summary: '整体通过',
        recommendations: ['继续复盘错题']
      },
      path_refreshed: true
    })

    expect(result).toMatchObject({
      hasResult: true,
      scoreValue: 72,
      isPassed: true,
      passThresholdValue: 60,
      correctCount: 3,
      totalCount: 4,
      accuracyPercent: 75,
      isPathRefreshed: true
    })
    expect(result.masteryChangeList[0]).toMatchObject({
      pointId: '5',
      pointName: 'HDFS',
      masteryBeforePercent: 30,
      masteryAfterPercent: 70
    })
    expect(result.feedbackReport.recommendationList).toEqual(['继续复盘错题'])
  })
})
