<template>
  <div ref="containerRef" class="knowledge-graph-container">
    <div class="graph-toolbar">
      <template v-if="normalizedMode === 'edit'">
        <n-button-group>
          <n-tooltip>
            <template #trigger>
              <n-button type="primary" size="small" @click="addNode">
                <template #icon>
                  <AppIcon name="Plus" />
                </template>
              </n-button>
            </template>
            添加节点
          </n-tooltip>
          <n-tooltip>
            <template #trigger>
              <n-button type="warning" size="small" @click="saveGraph">
                <template #icon>
                  <AppIcon name="Save" />
                </template>
              </n-button>
            </template>
            保存图谱
          </n-tooltip>
        </n-button-group>
        <div class="toolbar-divider"></div>
      </template>

      <n-auto-complete
        v-model:value="searchText"
        clearable
        size="small"
        :input-props="{ 'aria-label': '搜索知识点' }"
        :options="searchOptions"
        placeholder="搜索知识点"
        class="graph-search"
        @select="focusNodeByName"
      >
        <template #prefix>
          <AppIcon name="Search" />
        </template>
      </n-auto-complete>

      <n-select
        v-model:value="chapterFilter"
        clearable
        size="small"
        :options="chapterOptions"
        placeholder="全部章节"
        class="graph-filter"
      />
      <n-select
        v-model:value="masteryFilter"
        clearable
        size="small"
        :options="masteryBandOptions"
        placeholder="全部掌握度"
        class="graph-filter"
      />

      <n-button-group>
        <n-tooltip>
          <template #trigger>
            <n-button size="small" @click="zoomGraph(1.18)">
              <template #icon>
                <AppIcon name="Plus" />
              </template>
            </n-button>
          </template>
          放大
        </n-tooltip>
        <n-tooltip>
          <template #trigger>
            <n-button size="small" @click="zoomGraph(0.84)">
              <template #icon>
                <AppIcon name="DismissCircle" />
              </template>
            </n-button>
          </template>
          缩小
        </n-tooltip>
        <n-tooltip>
          <template #trigger>
            <n-button size="small" @click="fitView">
              <template #icon>
                <AppIcon name="Eye" />
              </template>
            </n-button>
          </template>
          适配视图
        </n-tooltip>
      </n-button-group>
    </div>

    <div class="graph-status-row">
      <div class="graph-legend" aria-label="图例">
        <template v-if="normalizedMode === 'view'">
          <span class="legend-item"><span class="legend-dot mastered"></span>已掌握</span>
          <span class="legend-item"><span class="legend-dot reinforce"></span>需巩固</span>
          <span class="legend-item"><span class="legend-dot weak"></span>薄弱</span>
          <span class="legend-item"><span class="legend-dot unknown"></span>暂无掌握度</span>
        </template>
        <template v-else>
          <span class="legend-item"><span class="legend-dot chapter"></span>章节分组</span>
        </template>
        <span class="legend-item"><span class="legend-line prerequisite"></span>先修关系</span>
        <span class="legend-item"><span class="legend-line related"></span>关联关系</span>
        <span class="legend-item"><span class="legend-line includes"></span>包含关系</span>
      </div>
      <n-alert
        v-if="normalizedMode === 'view' && masteryUnavailable"
        type="warning"
        :bordered="false"
        class="mastery-alert"
      >
        掌握度暂不可用，当前按结构关系展示。
      </n-alert>
    </div>

    <div class="graph-summary" aria-label="图谱统计">
      <span>{{ visibleGraph.nodes.length }} / {{ graphData.nodes.length }} 个知识点</span>
      <span>{{ visibleGraph.edges.length }} 条关系</span>
      <span v-if="largeGraph">大图模式：已关闭力导动画</span>
      <span v-if="focusedNode">已聚焦：{{ focusedNode.nodeName }}</span>
    </div>

    <div
      ref="chartRef"
      class="graph-surface"
      :style="{ height: typeof height === 'number' ? `${height}px` : height }"
    ></div>

    <n-drawer v-model:show="drawerVisible" width="30%" display-directive="if">
      <n-drawer-content :title="drawerTitle" closable>
        <div v-if="selectedNode" class="node-drawer">
          <n-form label-placement="top">
            <n-form-item label="名称">
              <n-input v-model:value="selectedNode.nodeName" :disabled="normalizedMode === 'view'" />
            </n-form-item>
            <n-form-item label="章节">
              <n-input v-model:value="selectedNode.chapterText" :disabled="normalizedMode === 'view'" />
            </n-form-item>
            <n-form-item label="描述">
              <n-input
                v-model:value="selectedNode.nodeDescription"
                type="textarea"
                :autosize="{ minRows: 3 }"
                :disabled="normalizedMode === 'view'"
              />
            </n-form-item>
            <n-form-item v-if="normalizedMode === 'view'" label="掌握度">
              <n-progress
                :percentage="selectedNode.masteryRate === null ? 0 : Math.round(selectedNode.masteryRate * 100)"
                :color="getMasteryColor(selectedNode.masteryRate)"
              />
            </n-form-item>
          </n-form>

          <div v-if="nodeResources.length" class="resources-section">
            <h4>相关资源</h4>
            <div class="drawer-resource-list">
              <div v-for="resource in nodeResources" :key="resource.resourceId" class="drawer-resource-item">
                <span>{{ resource.resourceTitle }}</span>
                <a :href="resource.resourceUrl" target="_blank" rel="noopener noreferrer" class="resource-link">打开</a>
              </div>
            </div>
          </div>

          <div class="drawer-actions" v-if="normalizedMode === 'edit'">
            <n-button type="primary" @click="updateNodeData">更新节点</n-button>
            <n-button type="error" @click="deleteNode">删除节点</n-button>
          </div>
        </div>
      </n-drawer-content>
    </n-drawer>
  </div>
</template>

<script setup lang="ts">
/**
 * ECharts 单实现知识图谱组件。
 *
 * :Project: adaptive-edu
 * :File: KnowledgeGraphECharts.vue
 * :Author: Qintsg
 * :Date: 2026-06-13
 */
import { computed, nextTick, ref, watch } from 'vue'
import type { ECElementEvent } from 'echarts/core'

import AppIcon from '@/components/common/AppIcon.vue'
import { useEChart } from '@/composables/useEChart'
import { useThemeStore } from '@/stores/theme'
import { appMessage } from '@/utils/feedback'
import { getKnowledgePointDetail } from '@/api/student/knowledge'
import {
  buildChapterOptions,
  buildKnowledgeGraphOption,
  filterKnowledgeGraph,
  masteryBandOptions,
  normalizeGraphData,
  normalizeNodeDetail,
  normalizeNodeResources,
  type KnowledgeGraphDataModel,
  type KnowledgeGraphNodeModel,
  type KnowledgeGraphResourceModel,
  type MasteryBandValue
} from './knowledgeGraphModels'

type GraphMode = 'view' | 'edit'
type GraphEventPayload = KnowledgeGraphNodeModel | Record<string, unknown>

const props = withDefaults(defineProps<{
  data: { nodes?: unknown[]; edges?: unknown[] }
  mode?: GraphMode | string
  height?: number | string
  courseId?: number | string | null
  showDrawer?: boolean
  masteryUnavailable?: boolean
  focusPointId?: number | string | null
}>(), {
  data: () => ({ nodes: [], edges: [] }),
  mode: 'view',
  height: 600,
  courseId: null,
  showDrawer: true,
  masteryUnavailable: false,
  focusPointId: null
})

const emit = defineEmits<{
  save: [payload: { nodes: Array<Record<string, unknown>>; edges: Array<Record<string, unknown>> }]
  'node-click': [payload: GraphEventPayload]
  'resource-link': [payload: KnowledgeGraphResourceModel]
}>()

const themeStore = useThemeStore()
const containerRef = ref<HTMLElement | null>(null)
const chartRef = ref<HTMLElement | null>(null)
const searchText = ref('')
const chapterFilter = ref('')
const masteryFilter = ref<MasteryBandValue>('')
const selectedNode = ref<KnowledgeGraphNodeModel | null>(null)
const focusedNodeId = ref('')
const drawerVisible = ref(false)
const drawerTitle = ref('知识点详情')
const nodeResources = ref<KnowledgeGraphResourceModel[]>([])
const localNodes = ref<KnowledgeGraphNodeModel[]>([])
const localEdges = ref<KnowledgeGraphDataModel['edges']>([])
const graphZoom = ref(1)

const normalizedMode = computed<GraphMode>(() => (props.mode === 'edit' ? 'edit' : 'view'))
const graphData = computed<KnowledgeGraphDataModel>(() => ({
  nodes: localNodes.value,
  edges: localEdges.value
}))

const filters = computed(() => ({
  chapter: chapterFilter.value,
  masteryBand: masteryFilter.value,
  keyword: searchText.value
}))

const visibleGraph = computed(() => filterKnowledgeGraph(graphData.value, filters.value, focusedNodeId.value))
const largeGraph = computed(() => visibleGraph.value.nodes.length > 300)
const chapterOptions = computed(() => buildChapterOptions(graphData.value.nodes))
const searchOptions = computed(() => graphData.value.nodes
  .filter((node) => {
    const keyword = searchText.value.trim().toLowerCase()
    if (!keyword) return true
    return `${node.nodeName}${node.chapterText}`.toLowerCase().includes(keyword)
  })
  .slice(0, 12)
  .map((node) => ({
    label: `${node.nodeName}${node.chapterText ? ` · ${node.chapterText}` : ''}`,
    value: node.nodeName
  })))

const focusedNode = computed(() => graphData.value.nodes.find((node) => node.nodeId === focusedNodeId.value) || null)
const masteryUnavailable = computed(() => props.masteryUnavailable || (
  normalizedMode.value === 'view' && graphData.value.nodes.every((node) => node.masteryRate === null)
))

const { chartInstance, refresh, resize } = useEChart(
  chartRef,
  (mode) => buildKnowledgeGraphOption({
    data: graphData.value,
    filters: filters.value,
    focusedNodeId: focusedNodeId.value,
    mode: normalizedMode.value,
    targetElement: containerRef.value,
    themeMode: mode,
    zoom: graphZoom.value
  }),
  { immediate: true }
)

/**
 * 依据掌握度返回 Fluent 状态色。
 *
 * :param masteryRate: 掌握度，范围 0-1；null 表示暂无数据。
 * :returns: 可用于 Naive progress 的颜色。
 */
function getMasteryColor(masteryRate: number | null): string {
  const styles = window.getComputedStyle(containerRef.value || document.documentElement)
  if (normalizedMode.value === 'edit') return styles.getPropertyValue('--graph-node-edit').trim()
  if (masteryRate === null) return styles.getPropertyValue('--graph-node-unknown').trim()
  if (masteryRate >= 0.8) return styles.getPropertyValue('--graph-node-mastered').trim()
  if (masteryRate >= 0.6) return styles.getPropertyValue('--graph-node-reinforce').trim()
  return styles.getPropertyValue('--graph-node-weak').trim()
}

/**
 * 同步外部图谱数据到组件本地编辑状态。
 *
 * :returns: 无返回值。
 */
function syncLocalGraph(): void {
  const normalizedGraph = normalizeGraphData(props.data)
  localNodes.value = normalizedGraph.nodes
  localEdges.value = normalizedGraph.edges
}

/**
 * 处理图谱节点点击并向父层透传完整节点。
 *
 * :param event: ECharts 点击事件。
 * :returns: 无返回值。
 */
function handleChartClick(event: ECElementEvent): void {
  if (event.dataType !== 'node') return
  const eventData = event.data && typeof event.data === 'object' ? event.data as Record<string, unknown> : {}
  const clickedNode = graphData.value.nodes.find((node) => node.nodeId === String(eventData.id ?? ''))
  if (!clickedNode) return
  focusedNodeId.value = clickedNode.nodeId
  emit('node-click', clickedNode)
  void handleNodeClick(clickedNode)
}

/**
 * 展示节点详情，学生视图下按需加载详情资源。
 *
 * :param node: 被点击或选中的节点。
 * :returns: 无返回值。
 */
async function handleNodeClick(node: KnowledgeGraphNodeModel): Promise<void> {
  if (!props.showDrawer) return
  drawerTitle.value = node.nodeName || '知识点详情'

  if (normalizedMode.value === 'view' && props.courseId && node.pointId) {
    try {
      const detail = await getKnowledgePointDetail(node.pointId, props.courseId, {
        includeGraphRag: false
      })
      selectedNode.value = normalizeNodeDetail(node, detail)
      nodeResources.value = normalizeNodeResources(detail)
    } catch {
      selectedNode.value = { ...node }
      nodeResources.value = []
      appMessage.warning('知识点详情加载失败，已展示基础信息')
    }
  } else {
    selectedNode.value = { ...node }
    nodeResources.value = []
  }

  drawerVisible.value = true
}

/**
 * 聚焦搜索联想选中的节点。
 *
 * :param selectedName: 联想项中的知识点名称。
 * :returns: 无返回值。
 */
function focusNodeByName(selectedName: string): void {
  const matchedNode = graphData.value.nodes.find((node) => node.nodeName === selectedName)
  if (!matchedNode) return
  focusedNodeId.value = matchedNode.nodeId
  void nextTick(() => {
    refresh()
  })
}

/**
 * 缩放图谱视口。
 *
 * :param factor: 缩放倍率。
 * :returns: 无返回值。
 */
function zoomGraph(factor: number): void {
  graphZoom.value = Math.max(0.45, Math.min(2.4, Number((graphZoom.value * factor).toFixed(2))))
  refresh()
}

/**
 * 重置图谱视口到适配状态。
 *
 * :returns: 无返回值。
 */
function fitView(): void {
  graphZoom.value = 1
  refresh()
  resize()
}

/**
 * 添加一个临时知识点节点。
 *
 * :returns: 无返回值。
 */
function addNode(): void {
  const chapterText = chapterFilter.value || chapterOptions.value[0]?.value || '未分类'
  const newNode: KnowledgeGraphNodeModel = {
    nodeId: `temp-${Date.now()}`,
    pointId: '',
    nodeName: '新知识点',
    chapterText,
    nodeDescription: '',
    masteryRate: null,
    nodeType: 'knowledge'
  }
  localNodes.value = [...localNodes.value, newNode]
  selectedNode.value = { ...newNode }
  focusedNodeId.value = newNode.nodeId
  drawerTitle.value = '新增知识点'
  drawerVisible.value = true
}

/**
 * 将抽屉编辑内容写回本地图谱。
 *
 * :returns: 无返回值。
 */
function updateNodeData(): void {
  const activeNode = selectedNode.value
  if (!activeNode) return
  localNodes.value = localNodes.value.map((node) => (
    node.nodeId === activeNode.nodeId
      ? { ...node, ...activeNode, pointId: activeNode.pointId || node.pointId }
      : node
  ))
  drawerVisible.value = false
}

/**
 * 删除当前选中节点及相关边。
 *
 * :returns: 无返回值。
 */
function deleteNode(): void {
  const activeNode = selectedNode.value
  if (!activeNode) return
  localNodes.value = localNodes.value.filter((node) => node.nodeId !== activeNode.nodeId)
  localEdges.value = localEdges.value.filter((edge) => (
    edge.sourceNodeId !== activeNode.nodeId && edge.targetNodeId !== activeNode.nodeId
  ))
  selectedNode.value = null
  focusedNodeId.value = ''
  drawerVisible.value = false
}

/**
 * 保存当前图谱到父层。
 *
 * :returns: 无返回值。
 */
function saveGraph(): void {
  emit('save', {
    nodes: localNodes.value.map((node) => ({
      id: node.pointId || node.nodeId,
      point_id: node.pointId || node.nodeId,
      name: node.nodeName,
      point_name: node.nodeName,
      chapter: node.chapterText,
      description: node.nodeDescription,
      type: node.nodeType
    })),
    edges: localEdges.value.map((edge) => ({
      id: edge.edgeId,
      source: edge.sourceNodeId,
      target: edge.targetNodeId,
      source_id: edge.sourceNodeId,
      target_id: edge.targetNodeId,
      relation_type: edge.relationType,
      label: edge.relationType
    }))
  })
}

watch(
  () => props.data,
  () => {
    syncLocalGraph()
    refresh()
  },
  { deep: true, immediate: true }
)

watch([filters, focusedNodeId, graphZoom], () => {
  refresh()
})

watch(
  () => props.focusPointId,
  (pointId) => {
    const normalizedPointId = String(pointId ?? '')
    if (!normalizedPointId) return
    const matchedNode = graphData.value.nodes.find((node) => node.pointId === normalizedPointId)
    if (!matchedNode) return
    focusedNodeId.value = matchedNode.nodeId
    refresh()
  },
  { immediate: true }
)

watch(chartInstance, (chart, previousChart) => {
  previousChart?.off('click', handleChartClick)
  chart?.on('click', handleChartClick)
}, { immediate: true })

watch(
  () => themeStore.resolvedMode,
  () => {
    void nextTick(() => {
      refresh()
    })
  }
)
</script>

<style scoped src="./KnowledgeGraphECharts.css"></style>
