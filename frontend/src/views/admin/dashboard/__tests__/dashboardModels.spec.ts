/**
 * 管理端控制台视图模型测试。
 *
 * :Project: adaptive-edu
 * :File: dashboardModels.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-17
 */
import {
  normalizeOverviewStats,
  normalizeRecentLog,
  normalizeSystemHealth
} from '../dashboardModels'

describe('views/admin/dashboard/dashboardModels', () => {
  it('normalizes overview stats from snake case payload', () => {
    const result = normalizeOverviewStats({
      user_count: 12,
      course_count: 3,
      class_count: 2,
      online_rate: '99.9%',
      role_distribution: {
        student: 9,
        teacher: 2,
        admin: 1
      }
    })

    expect(result.stats).toEqual({
      userCount: 12,
      courseCount: 3,
      classCount: 2,
      onlineRate: '99.9%'
    })
    expect(result.roleDistribution.student).toBe(9)
  })

  it('keeps Neo4j unavailable as error and blocks graph capability wording', () => {
    const health = normalizeSystemHealth({
      status: 'error',
      checks: {
        db: { status: 'ok', unapplied_migration_count: 0 },
        neo4j: {
          status: 'error',
          available: false,
          message: 'Neo4j 未配置，知识图谱服务不可用'
        },
        rag: { status: 'degraded', course_count: 1, absent_course_count: 1 },
        kt: { status: 'ok', model_exists: true },
        llm: { status: 'disabled', configured: false }
      }
    })

    const neo4j = health.cards.find(card => card.key === 'neo4j')

    expect(health.status).toBe('error')
    expect(neo4j).toEqual(expect.objectContaining({
      status: 'error',
      tagType: 'error',
      message: 'Neo4j 未配置，知识图谱服务不可用'
    }))
    expect(neo4j?.details).toContainEqual({ label: '图谱能力', value: '已阻断' })
  })

  it('upgrades legacy Neo4j disabled status to error', () => {
    const health = normalizeSystemHealth({
      status: 'degraded',
      checks: {
        neo4j: {
          status: 'disabled',
          available: false,
          message: 'Neo4j 未配置'
        }
      }
    })

    const neo4j = health.cards.find(card => card.key === 'neo4j')

    expect(neo4j).toEqual(expect.objectContaining({
      status: 'error',
      statusText: '错误',
      tagType: 'error'
    }))
  })

  it('does not invent numbers for RAG health summary', () => {
    const health = normalizeSystemHealth({
      checks: {
        rag: {
          status: 'degraded',
          course_count: 8,
          indexed_course_count: 3,
          stale_course_count: 2,
          absent_course_count: 1,
          failed_course_count: 1,
          building_course_count: 1
        }
      }
    })

    const rag = health.cards.find(card => card.key === 'rag')

    expect(rag?.details).toEqual([
      { label: '课程总数', value: '8' },
      { label: '已索引', value: '3' },
      { label: '过期/缺失', value: '2 / 1' },
      { label: '失败/构建中', value: '1 / 1' }
    ])
  })

  it('normalizes recent log relative time', () => {
    const log = normalizeRecentLog({
      id: 1,
      description: '批量停用用户',
      created_at: '2026-06-17T12:30:00+08:00'
    }, 0, new Date('2026-06-17T13:00:00+08:00'))

    expect(log).toEqual({
      id: 1,
      content: '批量停用用户',
      time: '30分钟前'
    })
  })
})
