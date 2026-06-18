<template>
  <div class="resource-list-view">
    <n-card class="page-header" shadow="never">
      <div class="header-content">
        <h2>课程资源</h2>
      </div>
    </n-card>

    <SectionCard
      title="资源列表"
      description="按资源类型、知识点和关键词筛选当前课程材料。"
      :status="resourceSectionStatus"
      empty-title="暂无学习资源"
      empty-description="本课程暂未上传匹配资源，可先去知识图谱了解课程结构，或清空筛选后重试。"
      error-title="资源加载失败"
      error-description="课程资源暂时无法获取，请检查网络后重试。"
      @retry="loadResources"
    >
      <template #emptyAction>
        <n-button type="primary" secondary @click="$router.push('/student/knowledge-map')">查看知识图谱</n-button>
      </template>

      <div class="filter-bar">
        <n-select
          v-model:value="resourceFilter.resourceType"
          placeholder="资源类型"
          clearable
          :options="resourceTypeOptions"
          class="filter-select"
          @update:value="handleResourceSearch"
        />
        <n-select
          v-model:value="resourceFilter.pointId"
          placeholder="按知识点筛选"
          clearable
          filterable
          :options="knowledgePointSelectOptions"
          class="knowledge-filter-select"
          @update:value="handleResourceSearch"
        />
        <n-input
          v-model:value="resourceFilter.keyword"
          placeholder="搜索资源"
          clearable
          class="keyword-input"
          @keyup.enter="handleResourceSearch"
        />
        <n-select
          v-model:value="resourceFilter.sortType"
          placeholder="排序方式"
          :options="sortTypeOptions"
          class="sort-select"
          @update:value="handleResourceSearch"
        />
        <n-button type="primary" @click="handleResourceSearch">搜索</n-button>
      </div>

      <template #loading>
        <div class="resource-skeleton-grid">
          <n-skeleton v-for="index in 6" :key="index" height="112px" animated />
        </div>
      </template>

      <div class="resource-grid">
        <button
          v-for="resourceRecord in resourceRecords"
          :key="resourceRecord.resourceId"
          class="resource-card"
          type="button"
          @click="openResource(resourceRecord)"
        >
          <div class="resource-icon">
            <n-icon :size="32">
              <VideoPlay v-if="resourceRecord.resourceTypeText === 'video'" />
              <Document v-else-if="resourceRecord.resourceTypeText === 'document'" />
              <Link v-else-if="resourceRecord.resourceTypeText === 'link'" />
              <EditPen v-else />
            </n-icon>
          </div>
          <div class="resource-info">
            <div class="resource-title">{{ resourceRecord.titleText }}</div>
            <div class="resource-meta">
              <n-tag size="small" :type="resourceRecord.typeTagType">{{ resourceRecord.typeLabel }}</n-tag>
              <n-tag v-if="resourceRecord.isServerHosted" size="small" type="success">本地资源</n-tag>
              <n-tag v-else-if="resourceRecord.hasExternalUrl" size="small" type="warning">外部链接</n-tag>
              <span v-if="resourceRecord.chapterLabel" class="chapter">{{ resourceRecord.chapterLabel }}</span>
              <span v-if="resourceRecord.durationSeconds" class="duration">
                {{ formatDuration(resourceRecord.durationSeconds) }}
              </span>
            </div>
            <div v-if="resourceRecord.descriptionText" class="resource-desc">{{ resourceRecord.descriptionText }}</div>
            <div v-if="resourceRecord.knowledgePointList.length" class="resource-kps">
              <n-tag
                v-for="knowledgePoint in resourceRecord.knowledgePointList"
                :key="knowledgePoint.pointId"
                size="small"
                type="info"
                class="knowledge-point-tag"
              >
                {{ knowledgePoint.pointName }}
              </n-tag>
              </div>
          </div>
        </button>
      </div>

      <n-pagination
        v-if="resourceRecords.length"
        v-model:page="pagination.page"
        v-model:page-size="pagination.pageSize"
        class="pagination"
        :item-count="totalResourceCount"
        :page-sizes="[12, 24, 48]"
        show-size-picker
        @update:page-size="handleResourcePageSizeChange"
        @update:page="handleResourcePageChange"
      />
    </SectionCard>
  </div>
</template>

<script setup lang="ts">
/**
 * 学生端课程资源页。
 *
 * :Project: adaptive-edu
 * :File: ResourceListView.vue
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import type { SelectOption, TagProps } from 'naive-ui'
import {
  Document24Regular as Document,
  Edit24Regular as EditPen,
  Link24Regular as Link,
  PlayCircle24Regular as VideoPlay
} from '@vicons/fluent'

import { toBackendAbsoluteUrl } from '@/api/backend'
import { getKnowledgePoints, getStudentResources, type StudentResourcesParams } from '@/api/student/knowledge'
import SectionCard, { type SectionCardStatus } from '@/components/common/SectionCard.vue'
import { useCourseStore } from '@/stores/course'
import { appMessage } from '@/utils/feedback'
import { asRecord, extractList, normalizeNumber, normalizeText } from './studentViewUtils'

interface KnowledgePointOptionModel {
  pointId: string
  pointName: string
}

interface ResourceRecordModel {
  resourceId: string
  titleText: string
  resourceTypeText: string
  typeLabel: string
  typeTagType: TagProps['type']
  descriptionText: string
  resourceUrl: string
  fileUrl: string
  openUrl: string
  isServerHosted: boolean
  hasExternalUrl: boolean
  durationSeconds: number
  chapterLabel: string
  sortOrder: number
  createdAtText: string
  knowledgePointList: KnowledgePointOptionModel[]
}

interface ResourceFilter {
  resourceType: string | null
  pointId: string | null
  keyword: string
  sortType: string
}

const courseStore = useCourseStore()
const route = useRoute()
const courseId = computed(() => courseStore.courseId)

const resourceTypeOptions: SelectOption[] = [
  { label: '视频', value: 'video' },
  { label: '文档', value: 'document' },
  { label: '外部链接', value: 'link' },
  { label: '练习', value: 'exercise' }
]

const sortTypeOptions: SelectOption[] = [
  { label: '默认排序', value: 'default' },
  { label: '按名称', value: 'title' },
  { label: '按类型', value: 'type' },
  { label: '最新创建', value: 'newest' }
]

const resourceTypeLabelMap: Record<string, string> = {
  video: '视频',
  document: '文档',
  link: '链接',
  exercise: '练习'
}

const resourceTypeTagMap: Record<string, TagProps['type']> = {
  video: 'error',
  document: 'info',
  link: 'warning',
  exercise: 'success'
}

const loading = ref(false)
const loadError = ref<unknown>(null)
const resourceRecords = ref<ResourceRecordModel[]>([])
const totalResourceCount = ref(0)
const knowledgePointOptions = ref<KnowledgePointOptionModel[]>([])
const resourceFilter = reactive<ResourceFilter>({ resourceType: null, pointId: null, keyword: '', sortType: 'default' })
const pagination = reactive({ page: 1, pageSize: 12 })
const knowledgePointSelectOptions = computed<SelectOption[]>(() => knowledgePointOptions.value.map(knowledgePoint => ({
  label: knowledgePoint.pointName,
  value: knowledgePoint.pointId
})))
const resourceSectionStatus = computed<SectionCardStatus>(() => {
  if (loading.value) return 'loading'
  if (loadError.value) return 'error'
  return resourceRecords.value.length ? 'ready' : 'empty'
})

const resourceTypePriority: Record<string, number> = {
  document: 0,
  video: 1,
  exercise: 2,
  link: 3
}

/**
 * 读取单值路由查询参数。
 *
 * :param value: 路由查询值。
 * :returns: 查询文本。
 */
function normalizeQueryValue(value: unknown): string {
  if (Array.isArray(value)) {
    return normalizeText(value[0])
  }
  return normalizeText(value)
}

/**
 * 从路由查询参数同步资源筛选条件。
 *
 * :returns: 是否更新了筛选条件。
 */
function applyRouteResourceFilter(): boolean {
  const nextType = normalizeQueryValue(route.query.type)
  const nextPointId = normalizeQueryValue(route.query.point_id ?? route.query.pointId)
  const nextKeyword = normalizeQueryValue(route.query.keyword)
  const normalizedType = resourceTypeOptions.some(option => option.value === nextType) ? nextType : ''
  const shouldUpdate = (
    resourceFilter.resourceType !== (normalizedType || null)
    || resourceFilter.pointId !== (nextPointId || null)
    || resourceFilter.keyword !== nextKeyword
  )

  if (!shouldUpdate) return false
  resourceFilter.resourceType = normalizedType || null
  resourceFilter.pointId = nextPointId || null
  resourceFilter.keyword = nextKeyword
  pagination.page = 1
  return true
}

/**
 * 收敛标识符字段。
 *
 * :param rawValue: 原始值。
 * :returns: 字符串标识。
 */
function normalizeIdentifier(rawValue: unknown): string {
  return normalizeText(rawValue).trim()
}

/**
 * 收敛资源类型。
 *
 * :param rawValue: 原始值。
 * :returns: 资源类型。
 */
function normalizeResourceType(rawValue: unknown): string {
  return normalizeText(rawValue) || 'document'
}

/**
 * 构造默认资源模型。
 *
 * :returns: 默认资源模型。
 */
function buildDefaultResourceRecord(): ResourceRecordModel {
  return {
    resourceId: '',
    titleText: '',
    resourceTypeText: 'document',
    typeLabel: '文档',
    typeTagType: 'info',
    descriptionText: '',
    resourceUrl: '',
    fileUrl: '',
    openUrl: '',
    isServerHosted: false,
    hasExternalUrl: false,
    durationSeconds: 0,
    chapterLabel: '',
    sortOrder: 0,
    createdAtText: '',
    knowledgePointList: []
  }
}

/**
 * 将知识点数据映射为稳定选项模型。
 *
 * :param rawKnowledgePoint: 知识点原始数据。
 * :returns: 知识点选项模型。
 */
function normalizeKnowledgePointOption(rawKnowledgePoint: unknown): KnowledgePointOptionModel {
  const knowledgePoint = asRecord(rawKnowledgePoint)
  return {
    pointId: normalizeIdentifier(knowledgePoint.point_id ?? knowledgePoint.id),
    pointName: normalizeText(knowledgePoint.point_name ?? knowledgePoint.name) || '未命名知识点'
  }
}

/**
 * 将资源接口返回收敛为页面稳定模型。
 *
 * :param rawResource: 资源原始数据。
 * :returns: 资源卡片模型。
 */
function normalizeResourceRecord(rawResource: unknown): ResourceRecordModel {
  const resource = asRecord(rawResource)
  const resourceTypeText = normalizeResourceType(resource.resource_type ?? resource.type)
  const resourceUrl = toBackendAbsoluteUrl(normalizeText(resource.url))
  const fileUrl = toBackendAbsoluteUrl(normalizeText(resource.file))
  const openUrl = resourceUrl || fileUrl

  return {
    ...buildDefaultResourceRecord(),
    resourceId: normalizeIdentifier(resource.resource_id ?? resource.id),
    titleText: normalizeText(resource.title),
    resourceTypeText,
    typeLabel: resourceTypeLabelMap[resourceTypeText] || resourceTypeText,
    typeTagType: resourceTypeTagMap[resourceTypeText] || 'info',
    descriptionText: normalizeText(resource.description),
    resourceUrl,
    fileUrl,
    openUrl,
    isServerHosted: Boolean(fileUrl && !resourceUrl),
    hasExternalUrl: Boolean(resourceUrl),
    durationSeconds: normalizeNumber(resource.duration),
    chapterLabel: normalizeText(resource.chapter_number ?? resource.chapter),
    sortOrder: normalizeNumber(resource.sort_order),
    createdAtText: normalizeText(resource.created_at),
    knowledgePointList: extractList(resource.knowledge_points ?? resource.points, [])
      .map(rawKnowledgePoint => normalizeKnowledgePointOption(rawKnowledgePoint))
  }
}

/**
 * 收敛资源列表响应。
 *
 * :param rawPayload: 资源列表响应。
 * :returns: 资源记录和总数。
 */
function normalizeResourceListPayload(rawPayload: unknown): {
  records: ResourceRecordModel[]
  totalCount: number
} {
  const payload = asRecord(rawPayload)
  return {
    records: extractList(payload.resources, []).map(rawResource => normalizeResourceRecord(rawResource)),
    totalCount: normalizeNumber(payload.total)
  }
}

/**
 * 收敛知识点列表响应。
 *
 * :param rawPayload: 知识点响应。
 * :returns: 知识点选项。
 */
function normalizeKnowledgePointListPayload(rawPayload: unknown): KnowledgePointOptionModel[] {
  return extractList(asRecord(rawPayload).points, [])
    .map(rawKnowledgePoint => normalizeKnowledgePointOption(rawKnowledgePoint))
}

/**
 * 解析章节排序值。
 *
 * :param chapterNumber: 章节文本。
 * :returns: 排序值。
 */
function parseChapterOrder(chapterNumber: string): number {
  const matchedNumber = chapterNumber.trim().match(/\d+/)
  return matchedNumber ? Number(matchedNumber[0]) : Number.MAX_SAFE_INTEGER
}

/**
 * 排序资源。
 *
 * :param items: 资源列表。
 * :returns: 排序后的资源。
 */
function sortResources(items: ResourceRecordModel[]): ResourceRecordModel[] {
  return [...items].sort((leftItem, rightItem) => {
    if (resourceFilter.sortType === 'title') {
      return leftItem.titleText.localeCompare(rightItem.titleText, 'zh-CN')
    }
    if (resourceFilter.sortType === 'type') {
      return (resourceTypePriority[leftItem.resourceTypeText] ?? 99) - (resourceTypePriority[rightItem.resourceTypeText] ?? 99)
        || leftItem.titleText.localeCompare(rightItem.titleText, 'zh-CN')
    }
    if (resourceFilter.sortType === 'newest') {
      return new Date(rightItem.createdAtText || 0).getTime() - new Date(leftItem.createdAtText || 0).getTime()
    }

    return parseChapterOrder(leftItem.chapterLabel) - parseChapterOrder(rightItem.chapterLabel)
      || leftItem.sortOrder - rightItem.sortOrder
      || (resourceTypePriority[leftItem.resourceTypeText] ?? 99) - (resourceTypePriority[rightItem.resourceTypeText] ?? 99)
      || leftItem.titleText.localeCompare(rightItem.titleText, 'zh-CN')
  })
}

/**
 * 格式化资源时长。
 *
 * :param seconds: 秒数。
 * :returns: 展示文本。
 */
function formatDuration(seconds: number): string {
  const totalSeconds = normalizeNumber(seconds)
  if (!totalSeconds) return ''
  const minutes = Math.floor(totalSeconds / 60)
  const restSeconds = totalSeconds % 60
  return minutes > 0 ? `${minutes}分${restSeconds > 0 ? restSeconds + '秒' : ''}` : `${restSeconds}秒`
}

/**
 * 搜索资源。
 *
 * :returns: 无返回值。
 */
function handleResourceSearch(): void {
  pagination.page = 1
  void loadResources()
}

/**
 * 更新每页数量。
 *
 * :param pageSize: 每页数量。
 * :returns: 无返回值。
 */
function handleResourcePageSizeChange(pageSize: number): void {
  pagination.page = 1
  pagination.pageSize = pageSize
  void loadResources()
}

/**
 * 更新页码。
 *
 * :param pageNumber: 页码。
 * :returns: 无返回值。
 */
function handleResourcePageChange(pageNumber: number): void {
  pagination.page = pageNumber
  void loadResources()
}

/**
 * 加载资源。
 *
 * :returns: 无返回值。
 */
async function loadResources(): Promise<void> {
  if (!courseId.value) {
    appMessage.warning('请先选择课程')
    resourceRecords.value = []
    totalResourceCount.value = 0
    return
  }
  loading.value = true
  loadError.value = null
  try {
    const queryParams: StudentResourcesParams = {
      course_id: courseId.value,
      page: pagination.page,
      page_size: pagination.pageSize
    }
    if (resourceFilter.resourceType) queryParams.type = resourceFilter.resourceType
    if (resourceFilter.pointId) queryParams.point_id = resourceFilter.pointId
    if (resourceFilter.keyword) queryParams.keyword = resourceFilter.keyword
    if (resourceFilter.sortType && resourceFilter.sortType !== 'default') queryParams.sort = resourceFilter.sortType

    const resourceListPayload = normalizeResourceListPayload(await getStudentResources(queryParams))
    resourceRecords.value = sortResources(resourceListPayload.records)
    totalResourceCount.value = resourceListPayload.totalCount
  } catch (error) {
    console.error('加载资源失败:', error)
    resourceRecords.value = []
    totalResourceCount.value = 0
    loadError.value = error
    appMessage.error('加载资源失败')
  } finally {
    loading.value = false
  }
}

/**
 * 加载知识点筛选项。
 *
 * :returns: 无返回值。
 */
async function loadKnowledgePoints(): Promise<void> {
  if (!courseId.value) {
    knowledgePointOptions.value = []
    return
  }
  try {
    knowledgePointOptions.value = normalizeKnowledgePointListPayload(await getKnowledgePoints(courseId.value))
  } catch (error) {
    console.error('加载知识点失败:', error)
  }
}

/**
 * 打开资源。
 *
 * :param resourceRecord: 资源卡片模型。
 * :returns: 无返回值。
 */
function openResource(resourceRecord: ResourceRecordModel): void {
  if (resourceRecord.openUrl) {
    window.open(resourceRecord.openUrl, '_blank')
  } else {
    appMessage.info('该资源暂无可打开的链接')
  }
}

onMounted(() => {
  applyRouteResourceFilter()
  void loadResources()
  void loadKnowledgePoints()
})

watch(courseId, () => {
  void loadResources()
  void loadKnowledgePoints()
})

watch(
  () => route.query,
  () => {
    if (applyRouteResourceFilter()) {
      void loadResources()
    }
  }
)
</script>

<style scoped src="./ResourceListView.css"></style>
