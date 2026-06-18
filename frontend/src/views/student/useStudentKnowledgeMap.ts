/**
 * 学生知识图谱页面状态机。
 *
 * :Project: adaptive-edu
 * :File: useStudentKnowledgeMap.ts
 * :Author: Qintsg
 * :Date: 2026-06-13
 */
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { extractApiErrorMessage, isApiErrorHandled } from '@/api'
import { appMessage } from '@/utils/feedback'
import { useCourseStore } from '@/stores/course'
import { getKnowledgeMap, getKnowledgeMastery, getKnowledgePointDetail } from '@/api/student/knowledge'
import {
  applyMasteryToKnowledgeNodes,
  buildKnowledgeTree,
  getMasteryColor,
  normalizeIdentifier,
  normalizeKnowledgeMapPayload,
  normalizeMasteryPayload,
  normalizePointDetail,
  type KnowledgeEdgeModel,
  type KnowledgeNodeModel,
  type KnowledgeResourceModel,
  type KnowledgeTreeNodeModel,
  type PointDetailModel
} from './knowledgeMapModels'

interface GraphClickNode {
  pointId?: unknown
  point_id?: unknown
  id?: unknown
}

export function useStudentKnowledgeMap() {
  const router = useRouter()
  const route = useRoute()
  const courseStore = useCourseStore()
  const loading = ref(true)
  const viewMode = ref('graph')
  const drawerVisible = ref(false)
  const selectedPoint = ref<PointDetailModel | null>(null)
  const knowledgeNodes = ref<KnowledgeNodeModel[]>([])
  const knowledgeEdges = ref<KnowledgeEdgeModel[]>([])
  const knowledgeTree = ref<KnowledgeTreeNodeModel[]>([])
  const masteryUnavailable = ref(false)
  const detailLoading = ref(false)
  const graphRagLoading = ref(false)
  const graphRagLoaded = ref(false)

  const notifyLoadError = (error: unknown, fallbackMessage: string): void => {
    if (isApiErrorHandled(error)) return
    appMessage.error(extractApiErrorMessage(error, fallbackMessage))
  }

  const graphData = computed(() => ({
    nodes: knowledgeNodes.value.map((knowledgeNode) => ({
      id: knowledgeNode.nodeId,
      pointId: knowledgeNode.pointId,
      name: knowledgeNode.pointName,
      chapter: knowledgeNode.chapterText,
      description: knowledgeNode.nodeDescription,
      masteryRate: knowledgeNode.masteryRate,
      mastery_rate: knowledgeNode.masteryRate
    })),
    edges: knowledgeEdges.value.map((knowledgeEdge) => ({
      source: knowledgeEdge.sourceNodeId,
      target: knowledgeEdge.targetNodeId,
      label: knowledgeEdge.relationTypeText,
      relation_type: knowledgeEdge.relationTypeText
    }))
  }))

  const fetchKnowledgeMap = async (): Promise<void> => {
    if (!courseStore.courseId) {
      appMessage.warning('请先选择课程')
      await router.push('/student/course-select')
      return
    }

    loading.value = true
    try {
      const [knowledgeMapRawPayload, masteryRawPayload] = await Promise.allSettled([
        getKnowledgeMap(courseStore.courseId),
        getKnowledgeMastery(courseStore.courseId)
      ])
      if (knowledgeMapRawPayload.status === 'rejected') {
        throw knowledgeMapRawPayload.reason
      }
      const knowledgeMapPayload = normalizeKnowledgeMapPayload(knowledgeMapRawPayload.value)
      const masteryList = masteryRawPayload.status === 'fulfilled'
        ? normalizeMasteryPayload(masteryRawPayload.value)
        : []

      masteryUnavailable.value = masteryRawPayload.status === 'rejected'
      knowledgeNodes.value = applyMasteryToKnowledgeNodes(knowledgeMapPayload.nodes, masteryList)
      knowledgeEdges.value = knowledgeMapPayload.edges
      knowledgeTree.value = buildKnowledgeTree(knowledgeNodes.value)
      await focusPointFromRoute()
    } catch (error) {
      console.error('获取知识图谱失败:', error)
      notifyLoadError(error, '获取知识图谱失败')
    } finally {
      loading.value = false
    }
  }

  const loadPointDetail = async (pointId: string, includeGraphRag = false): Promise<void> => {
    try {
      if (includeGraphRag) {
        graphRagLoading.value = true
      } else {
        detailLoading.value = true
        graphRagLoaded.value = false
      }
      const rawPointDetail = await getKnowledgePointDetail(pointId, courseStore.courseId, {
        includeGraphRag
      })
      selectedPoint.value = normalizePointDetail(rawPointDetail)
      graphRagLoaded.value = includeGraphRag && Boolean(selectedPoint.value.graphRagSummary)
      drawerVisible.value = true
    } catch (error) {
      console.error('获取知识点详情失败:', error)
      notifyLoadError(error, includeGraphRag ? '图谱证据加载失败' : '获取知识点详情失败')
    } finally {
      detailLoading.value = false
      graphRagLoading.value = false
    }
  }

  const handleNodeClick = async (clickedNode: GraphClickNode): Promise<void> => {
    const pointId = normalizeIdentifier(clickedNode?.pointId ?? clickedNode?.point_id ?? clickedNode?.id)
    if (pointId) await loadPointDetail(pointId)
  }

  const handleTreeNodeClick = async (treeNode: KnowledgeTreeNodeModel): Promise<void> => {
    if (treeNode.pointId) await loadPointDetail(treeNode.pointId)
  }

  const openResource = (resourceItem: KnowledgeResourceModel): void => {
    if (resourceItem.resourceUrl) {
      window.open(resourceItem.resourceUrl, '_blank')
    } else {
      appMessage.info('资源暂不可用')
    }
  }

  const goToLearning = async (): Promise<void> => {
    if (selectedPoint.value?.pointId) {
      await router.push({
        name: 'LearningPath',
        query: {
          course_id: courseStore.courseId,
          weak_points: selectedPoint.value.pointId,
          source: 'knowledge_map',
          pointId: selectedPoint.value.pointId
        }
      })
      drawerVisible.value = false
    }
  }

  const loadGraphRagSupport = async (): Promise<void> => {
    const pointId = selectedPoint.value?.pointId
    if (!pointId) return
    await loadPointDetail(pointId, true)
  }

  const focusPointFromRoute = async (): Promise<void> => {
    const pointId = normalizeIdentifier(route.query.point_id ?? route.query.pointId)
    if (!pointId) return
    const targetNode = knowledgeNodes.value.find((node) => node.pointId === pointId)
    if (!targetNode) return
    await nextTick()
    await loadPointDetail(pointId)
  }

  onMounted(() => {
    void fetchKnowledgeMap()
  })

  watch(() => courseStore.courseContextKey, () => {
    selectedPoint.value = null
    drawerVisible.value = false
    void fetchKnowledgeMap()
  })

  watch(() => route.query.point_id ?? route.query.pointId, () => {
    void focusPointFromRoute()
  })

  return {
    courseStore,
    drawerVisible,
    detailLoading,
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
  }
}
