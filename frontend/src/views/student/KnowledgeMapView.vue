<template>
  <div class="knowledge-map-view fade-in-up">
    <n-card class="map-card" shadow="hover">
      <template #header>
        <div class="card-header">
          <span>知识图谱</span>
          <div class="header-actions">
            <n-button-group>
              <n-button :type="viewMode === 'graph' ? 'primary' : ''" @click="viewMode = 'graph'">
                图谱视图
              </n-button>
              <n-button :type="viewMode === 'list' ? 'primary' : ''" @click="viewMode = 'list'">
                列表视图
              </n-button>
            </n-button-group>
          </div>
        </div>
      </template>

      <!-- 加载状态 -->
      <div v-if="loading" class="loading-container">
        <n-skeleton :rows="10" animated />
      </div>

      <!-- 图谱视图 -->
      <div v-else-if="viewMode === 'graph'" class="graph-container">
        <KnowledgeGraphECharts v-if="graphData.nodes.length" :data="graphData" :height="'calc(100vh - 280px)'"
          mode="view" :courseId="courseStore.courseId" :showDrawer="false" :mastery-unavailable="masteryUnavailable"
          :focus-point-id="routeFocusPointId" @node-click="handleNodeClick" />
        <n-empty v-else description="暂无知识图谱数据" />
      </div>

      <!-- 列表视图 -->
      <div v-else class="list-container">
        <n-tree :data="knowledgeTree" :props="{ label: 'labelText', children: 'children' }" node-key="treeId"
          default-expand-all>
          <template #default="{ node, data }">
            <div class="tree-node" @click="handleTreeNodeClick(data)">
              <span>{{ node.label }}</span>
              <n-progress :percentage="data.masteryPercent || 0" :stroke-width="6"
                :format="(percentage) => `${percentage}%`" style="width: 100px; margin-left: 16px;" />
            </div>
          </template>
        </n-tree>
      </div>
    </n-card>

    <!-- 知识点详情抽屉 -->
    <n-drawer v-model:show="drawerVisible" :width="400" placement="right" display-directive="if">
      <n-drawer-content :title="selectedPoint?.pointName || '知识点详情'" closable>
      <div v-if="selectedPoint" class="point-detail">
        <n-spin :show="detailLoading">
        <div class="detail-section">
          <h4>掌握程度</h4>
          <n-progress :percentage="Math.round((selectedPoint.masteryRate || 0) * 100)" :stroke-width="12"
            :color="getMasteryColor(selectedPoint.masteryRate)" />
        </div>

        <div class="detail-section">
          <h4>学习依据</h4>
          <div class="detail-metrics">
            <div class="metric-item">
              <span class="metric-value">{{ selectedPoint.resourceCount }}</span>
              <span class="metric-label">相关资源</span>
            </div>
            <div class="metric-item">
              <span class="metric-value">{{ selectedPoint.questionCount }}</span>
              <span class="metric-label">相关题目</span>
            </div>
          </div>
          <p class="recent-practice">
            {{ selectedPoint.recentPracticeText || '暂无最近练习记录' }}
          </p>
        </div>

        <div v-if="selectedPoint.tagList.length || selectedPoint.cognitiveDimensionText || selectedPoint.categoryText"
          class="detail-section">
          <h4>属性信息</h4>
          <div class="point-attrs">
            <n-tag v-if="selectedPoint.cognitiveDimensionText" size="small" type="warning">{{
              selectedPoint.cognitiveDimensionText }}</n-tag>
            <n-tag v-if="selectedPoint.categoryText" size="small" type="success">{{ selectedPoint.categoryText
              }}</n-tag>
            <n-tag v-for="tagText in selectedPoint.tagList" :key="tagText" size="small" type="info">{{ tagText
              }}</n-tag>
          </div>
        </div>

        <div v-if="selectedPoint.teachingGoalText" class="detail-section">
          <h4>教学目标</h4>
          <p>{{ selectedPoint.teachingGoalText }}</p>
        </div>

        <div class="detail-section">
          <h4>概念描述</h4>
          <p>{{ selectedPoint.descriptionText || '暂无描述' }}</p>
        </div>

        <div v-if="selectedPoint.prerequisiteList.length" class="detail-section">
          <h4>前置知识</h4>
          <div class="point-tags">
            <n-tag v-for="relatedPoint in selectedPoint.prerequisiteList" :key="relatedPoint.pointId" size="small"
              type="info" class="clickable-tag" @click="loadPointDetail(relatedPoint.pointId)">
              {{ relatedPoint.pointName }}
            </n-tag>
          </div>
        </div>

        <div v-if="selectedPoint.postrequisiteList.length" class="detail-section">
          <h4>后续知识</h4>
          <div class="point-tags">
            <n-tag v-for="relatedPoint in selectedPoint.postrequisiteList" :key="relatedPoint.pointId" size="small"
              class="clickable-tag" @click="loadPointDetail(relatedPoint.pointId)">
              {{ relatedPoint.pointName }}
            </n-tag>
          </div>
        </div>

        <div v-if="selectedPoint.resourceList.length" class="detail-section">
          <h4>相关资源</h4>
          <div class="resource-list">
            <div v-for="resourceItem in selectedPoint.resourceList" :key="resourceItem.resourceId" class="resource-item"
              @click="openResource(resourceItem)">
              <n-icon>
                <VideoPlay v-if="resourceItem.resourceType === 'video'" />
                <Document v-else-if="resourceItem.resourceType === 'document'" />
                <Edit v-else />
              </n-icon>
              <span class="resource-title">{{ resourceItem.resourceTitle }}</span>
              <span v-if="resourceItem.durationText" class="resource-duration">{{ resourceItem.durationText }}</span>
            </div>
          </div>
        </div>

        <div class="detail-section">
          <div class="section-title-row">
            <h4>图谱证据</h4>
            <n-button size="small" :loading="graphRagLoading" @click="loadGraphRagSupport">
              深入解释
            </n-button>
          </div>
          <p v-if="selectedPoint.graphRagSummary">{{ selectedPoint.graphRagSummary }}</p>
          <p v-else class="muted-text">默认不加载慢链路证据，点击后检索 GraphRAG 支撑材料。</p>
          <div v-if="selectedPoint.graphRagSources.length" class="evidence-list">
            <a v-for="source in selectedPoint.graphRagSources" :key="source.title + source.url" :href="source.url || '#'"
              target="_blank" rel="noopener noreferrer" class="evidence-item">
              <span>{{ source.title }}</span>
              <small v-if="source.snippet">{{ source.snippet }}</small>
            </a>
          </div>
          <n-tag v-if="graphRagLoaded" size="small" type="success">已加载图谱证据</n-tag>
        </div>

        <div class="detail-actions">
          <n-button type="primary" @click="goToLearning">
            针对该知识点练习
          </n-button>
        </div>
        </n-spin>
      </div>
      </n-drawer-content>
    </n-drawer>

  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import {
  Document24Regular as Document,
  Edit24Regular as Edit,
  PlayCircle24Regular as VideoPlay
} from '@vicons/fluent'
import KnowledgeGraphECharts from '@/components/knowledge/KnowledgeGraphECharts.vue'
import { useStudentKnowledgeMap } from './useStudentKnowledgeMap'

const route = useRoute()
const routeFocusPointId = computed(() => String(route.query.point_id || route.query.pointId || ''))

const {
  courseStore,
  detailLoading,
  drawerVisible,
  graphRagLoaded,
  graphRagLoading,
  getMasteryColor,
  goToLearning,
  graphData,
  handleNodeClick,
  handleTreeNodeClick,
  knowledgeTree,
  loadPointDetail,
  loadGraphRagSupport,
  loading,
  masteryUnavailable,
  openResource,
  selectedPoint,
  viewMode
} = useStudentKnowledgeMap()
</script>

<style scoped src="./KnowledgeMapView.css"></style>
