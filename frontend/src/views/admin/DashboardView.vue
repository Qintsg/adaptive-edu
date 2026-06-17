<template>
  <n-spin :show="loading">
    <div class="dashboard-view">
      <div class="stat-grid">
        <n-card v-for="card in statCards" :key="card.key" class="stat-card" shadow="hover">
          <div class="stat-icon" :class="card.tone">
            <AppIcon :name="card.icon" :size="24" />
          </div>
          <div class="stat-info">
            <div class="stat-value">{{ card.value }}</div>
            <div class="stat-label">{{ card.label }}</div>
          </div>
        </n-card>
      </div>

      <n-card class="health-panel" shadow="hover">
        <template #header>
          <div class="health-panel__header">
            <div>
              <h3>系统健康</h3>
              <p>PostgreSQL、Neo4j、RAG、KT 与 LLM 配置实时状态。</p>
            </div>
            <div class="health-panel__actions">
              <n-tag :type="getHealthTagType(systemHealth.status)" bordered>
                {{ systemHealth.statusText }}
              </n-tag>
              <n-button size="small" secondary :loading="healthLoading" @click="loadHealthData">
                <template #icon>
                  <AppIcon name="ArrowSync" />
                </template>
                刷新健康
              </n-button>
            </div>
          </div>
        </template>

        <div class="health-grid">
          <div
            v-for="card in systemHealth.cards"
            :key="card.key"
            class="health-card"
            :class="`health-card--${card.status}`"
          >
            <div class="health-card__topline">
              <strong>{{ card.title }}</strong>
              <n-tag :type="card.tagType" size="small" bordered>
                {{ card.statusText }}
              </n-tag>
            </div>
            <p>{{ card.message }}</p>
            <dl>
              <div v-for="detail in card.details" :key="`${card.key}-${detail.label}`">
                <dt>{{ detail.label }}</dt>
                <dd>{{ detail.value }}</dd>
              </div>
            </dl>
          </div>
        </div>
      </n-card>

      <div class="content-grid">
        <n-card shadow="hover">
          <template #header>角色分布</template>
          <div class="role-stats">
            <div v-for="role in roleItems" :key="role.key" class="role-item">
              <span class="role-label">{{ role.label }}</span>
              <n-progress
                :percentage="rolePercent(role.key)"
                :stroke-width="16"
                :color="role.color"
                :rail-color="role.railColor"
              />
            </div>
          </div>
        </n-card>
        <n-card shadow="hover">
          <template #header>最近活动</template>
          <n-timeline v-if="recentLogs.length">
            <n-timeline-item v-for="log in recentLogs" :key="log.id" :timestamp="log.time">
              {{ log.content }}
            </n-timeline-item>
          </n-timeline>
          <n-empty v-else description="暂无活动记录" :image-size="80" />
        </n-card>
      </div>
    </div>
  </n-spin>
</template>

<script setup lang="ts">
/**
 * 管理端仪表盘视图。
 *
 * :Project: adaptive-edu
 * :File: DashboardView.vue
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import { computed, onMounted, ref } from 'vue'

import AppIcon from '@/components/common/AppIcon.vue'
import { appMessage } from '@/utils/feedback'
import { getLogs } from '@/api/admin/log'
import {
  getAdminSystemHealth,
  getOverviewStats
} from '@/api/admin/statistics'
import {
  buildDefaultStats,
  getHealthTagType,
  normalizeOverviewStats,
  normalizeRecentLog,
  normalizeSystemHealth,
  type DashboardStats,
  type NormalizedHealth,
  type RecentLog,
  type RoleKey
} from './dashboard/dashboardModels'

const loading = ref(false)
const healthLoading = ref(false)
const stats = ref<DashboardStats>(buildDefaultStats())
const roleDistribution = ref<Record<RoleKey, number>>({ student: 0, teacher: 0, admin: 0 })
const recentLogs = ref<RecentLog[]>([])
const systemHealth = ref<NormalizedHealth>(normalizeSystemHealth(null))

const roleItems: Array<{ key: RoleKey; label: string; color: string; railColor: string }> = [
  {
    key: 'student',
    label: '学生',
    color: 'var(--fl-color-brand-background)',
    railColor: 'var(--fl-color-brand-subtle-background)'
  },
  {
    key: 'teacher',
    label: '教师',
    color: 'var(--fl-color-status-warning)',
    railColor: 'var(--fl-color-brand-subtle-background)'
  },
  {
    key: 'admin',
    label: '管理员',
    color: 'var(--fl-color-status-danger)',
    railColor: 'var(--fl-color-brand-subtle-background)'
  }
]

const statCards = computed(() => [
  {
    key: 'users',
    label: '用户总数',
    value: stats.value.userCount.toLocaleString('zh-CN'),
    icon: 'User',
    tone: 'tone-brand'
  },
  {
    key: 'courses',
    label: '课程总数',
    value: stats.value.courseCount.toLocaleString('zh-CN'),
    icon: 'Reading',
    tone: 'tone-success'
  },
  {
    key: 'classes',
    label: '班级总数',
    value: stats.value.classCount.toLocaleString('zh-CN'),
    icon: 'School',
    tone: 'tone-warning'
  },
  {
    key: 'online',
    label: '系统在线率',
    value: stats.value.onlineRate,
    icon: 'DataAnalysis',
    tone: 'tone-info'
  }
])

/**
 * 计算角色百分比。
 *
 * :param role: 角色键。
 * :returns: 角色占比。
 */
function rolePercent(role: RoleKey): number {
  const total = stats.value.userCount || 1
  return Math.round(((roleDistribution.value[role] || 0) / total) * 100)
}

/**
 * 加载系统健康数据。
 *
 * :returns: 无返回值。
 */
async function loadHealthData(): Promise<void> {
  healthLoading.value = true
  try {
    systemHealth.value = normalizeSystemHealth(await getAdminSystemHealth())
  } catch (error) {
    console.error('加载系统健康失败:', error)
    appMessage.error('加载系统健康失败')
    systemHealth.value = normalizeSystemHealth({
      status: 'error',
      checks: {
        db: { status: 'error', message: '系统健康接口不可用' },
        neo4j: {
          status: 'error',
          available: false,
          message: '无法确认 Neo4j 状态，知识图谱与 GraphRAG 图增强能力按不可用处理'
        }
      }
    })
  } finally {
    healthLoading.value = false
  }
}

/**
 * 加载仪表盘数据。
 *
 * :returns: 无返回值。
 */
async function loadDashboardData(): Promise<void> {
  loading.value = true
  try {
    const [overviewStatsResult, recentLogsResult, healthResult] = await Promise.allSettled([
      getOverviewStats(),
      getLogs({ page: 1, page_size: 5 }),
      getAdminSystemHealth()
    ])

    if (overviewStatsResult.status === 'fulfilled') {
      const overviewStats = normalizeOverviewStats(overviewStatsResult.value)
      stats.value = overviewStats.stats
      roleDistribution.value = overviewStats.roleDistribution
    }

    if (recentLogsResult.status === 'fulfilled') {
      const rawLogs = Array.isArray(recentLogsResult.value.results) ? recentLogsResult.value.results : []
      recentLogs.value = rawLogs.slice(0, 5).map((log, index) => normalizeRecentLog(log, index))
    }

    if (healthResult.status === 'fulfilled') {
      systemHealth.value = normalizeSystemHealth(healthResult.value)
    } else {
      await loadHealthData()
    }
  } catch (error) {
    console.error('加载仪表盘数据失败:', error)
    appMessage.error('加载仪表盘数据失败')
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  void loadDashboardData()
})
</script>

<style scoped>
.dashboard-view {
  padding: 0;
}

.stat-grid,
.content-grid,
.health-grid {
  display: grid;
  gap: 20px;
}

.stat-grid {
  grid-template-columns: repeat(4, minmax(0, 1fr));
}

.content-grid {
  grid-template-columns: repeat(2, minmax(0, 1fr));
  margin-top: 20px;
}

.health-panel {
  margin-top: 20px;
}

.health-panel__header,
.health-panel__actions,
.health-card__topline {
  display: flex;
  align-items: center;
  gap: 12px;
}

.health-panel__header {
  justify-content: space-between;
  flex-wrap: wrap;
}

.health-panel__header h3 {
  margin: 0;
  font-size: 16px;
}

.health-panel__header p {
  margin: 6px 0 0;
  color: var(--fl-color-neutral-foreground-3);
  font-size: 13px;
}

.health-grid {
  grid-template-columns: repeat(5, minmax(0, 1fr));
}

.health-card {
  min-height: 178px;
  border: 1px solid var(--border-color);
  border-radius: 8px;
  padding: 14px;
  background: var(--card-bg);
}

.health-card--error {
  border-color: rgba(196, 49, 75, 0.45);
  background: rgba(196, 49, 75, 0.06);
}

.health-card--degraded,
.health-card--disabled {
  border-color: rgba(199, 113, 0, 0.4);
  background: rgba(199, 113, 0, 0.06);
}

.health-card__topline {
  justify-content: space-between;
}

.health-card p {
  min-height: 40px;
  margin: 10px 0 12px;
  color: var(--fl-color-neutral-foreground-3);
  font-size: 13px;
  line-height: 1.5;
}

.health-card dl {
  display: grid;
  gap: 8px;
  margin: 0;
}

.health-card dl div {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  font-size: 12px;
}

.health-card dt {
  color: var(--fl-color-neutral-foreground-3);
}

.health-card dd {
  margin: 0;
  color: var(--fl-color-neutral-foreground-1);
  text-align: right;
  word-break: break-word;
}

.stat-card {
  transition: transform 0.18s ease, box-shadow 0.18s ease;
}

.stat-card:hover {
  transform: translateY(-2px);
}

.stat-card :deep(.n-card__body) {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 20px;
}

.stat-icon {
  width: 56px;
  height: 56px;
  border-radius: var(--fl-radius-medium);
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--fl-color-neutral-background-1);
  background: var(--fl-color-brand-background);
  box-shadow: var(--fl-shadow-light);
  flex-shrink: 0;
}

.tone-brand {
  background: var(--fl-color-brand-background);
}

.tone-success {
  background: var(--fl-color-status-success);
}

.tone-warning {
  background: var(--fl-color-status-warning);
}

.tone-info {
  color: var(--fl-color-neutral-foreground-1);
  background: var(--fl-color-brand-subtle-background);
}

.stat-value {
  font-size: 28px;
  font-weight: 700;
  color: var(--fl-color-neutral-foreground-1);
}

.stat-label {
  font-size: 14px;
  color: var(--fl-color-neutral-foreground-3);
  margin-top: 4px;
}

.role-stats {
  display: flex;
  flex-direction: column;
  gap: 20px;
  padding: 10px 0;
}

.role-item {
  display: flex;
  align-items: center;
  gap: 12px;
}

.role-label {
  width: 56px;
  font-size: 14px;
  color: var(--fl-color-neutral-foreground-2);
  flex-shrink: 0;
}

@media (max-width: 768px) {
  .stat-grid,
  .content-grid,
  .health-grid {
    grid-template-columns: minmax(0, 1fr);
  }

  .stat-card :deep(.n-card__body) {
    align-items: flex-start;
    padding: 16px;
  }

  .stat-value {
    font-size: 22px;
  }
}

@media (min-width: 769px) and (max-width: 1200px) {
  .stat-grid,
  .health-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
