<script setup lang="ts">
/**
 * Agent 生成资源证据抽屉。
 *
 * :Project: adaptive-edu
 * :File: EvidenceDrawer.vue
 * :Author: Qintsg
 * :Date: 2026-06-14
 */
import { computed } from 'vue'
import type { GeneratedLearningResource } from '@/api/student/agent'
import {
  canJumpAgentEvidence,
  getAgentEvidenceJumpText,
  getAgentEvidenceResourceTypeText,
  getAgentEvidenceSourceTypeText,
  isAgentCourseResourceEvidence,
  isAgentKnowledgeEvidence,
  normalizeAgentEvidenceList,
  type AgentEvidenceItem
} from './agentEvidenceModels'
import {
  NAlert,
  NButton,
  NDrawer,
  NDrawerContent,
  NEmpty,
  NTag
} from 'naive-ui'

const props = defineProps<{
  show: boolean
  resource: GeneratedLearningResource | null
  warnings?: string[]
}>()

const emit = defineEmits<{
  jumpKnowledge: [pointId: number, pointName: string]
  jumpResource: [resourceId: number | null, keyword: string]
  'update:show': [value: boolean]
}>()

const evidenceItems = computed(() => normalizeAgentEvidenceList(props.resource?.evidence || []))

/**
 * 跳转到证据来源。
 *
 * :param item: 证据项。
 * :returns: 无返回值。
 */
function jumpEvidence(item: AgentEvidenceItem): void {
  if (isAgentKnowledgeEvidence(item.sourceType) && item.id) {
    emit('jumpKnowledge', item.id, item.title)
    emit('update:show', false)
    return
  }
  if (isAgentCourseResourceEvidence(item.sourceType)) {
    emit('jumpResource', item.id, item.title)
    emit('update:show', false)
  }
}

/**
 * 跳转到资源关联知识点。
 *
 * :returns: 无返回值。
 */
function jumpResourceKnowledgePoint(): void {
  const pointId = props.resource?.knowledge_point_id
  if (!pointId) return
  emit('jumpKnowledge', pointId, props.resource?.knowledge_point_name || props.resource?.title || '')
  emit('update:show', false)
}
</script>

<template>
  <n-drawer
    :show="show"
    :width="420"
    placement="right"
    @update:show="value => emit('update:show', value)"
  >
    <n-drawer-content :title="resource?.title || '证据追溯'">
      <div class="evidence-drawer">
        <n-alert v-if="warnings?.length" type="warning" title="生成限制" :closable="false">
          <ul class="warning-list">
            <li v-for="warning in warnings" :key="warning">{{ warning }}</li>
          </ul>
        </n-alert>

        <n-alert v-if="!evidenceItems.length" type="warning" title="缺少课程证据" :closable="false">
          该资源未能关联课程证据，内容由模型根据模板生成，学习前请结合教师资料复核。
        </n-alert>

        <n-empty v-if="!evidenceItems.length" description="暂无课程证据">
          <template v-if="resource?.knowledge_point_id" #extra>
            <n-button type="primary" secondary @click="jumpResourceKnowledgePoint">
              查看关联知识点
            </n-button>
          </template>
        </n-empty>

        <div v-else class="evidence-list">
          <article v-for="item in evidenceItems" :key="`${item.sourceType}-${item.id}-${item.title}`" class="evidence-item">
            <div class="evidence-title-row">
              <h4>{{ item.title }}</h4>
              <n-tag size="small" :bordered="false">{{ getAgentEvidenceSourceTypeText(item.sourceType) }}</n-tag>
            </div>
            <p>{{ item.summary }}</p>
            <dl>
              <template v-if="item.resourceType">
                <dt>资源类型</dt>
                <dd>{{ getAgentEvidenceResourceTypeText(item.resourceType) }}</dd>
              </template>
              <template v-if="item.id">
                <dt>来源 ID</dt>
                <dd>{{ item.id }}</dd>
              </template>
            </dl>
            <div class="evidence-actions">
              <n-button
                size="small"
                secondary
                :disabled="!canJumpAgentEvidence(item)"
                @click="jumpEvidence(item)"
              >
                {{ getAgentEvidenceJumpText(item.sourceType) }}
              </n-button>
            </div>
          </article>
        </div>
      </div>
    </n-drawer-content>
  </n-drawer>
</template>

<style scoped>
.evidence-drawer {
  display: grid;
  gap: 16px;
}

.warning-list {
  margin: 0;
  padding-left: 18px;
}

.evidence-list {
  display: grid;
  gap: 12px;
}

.evidence-item {
  padding: 14px;
  border: 1px solid rgba(18, 154, 116, 0.14);
  border-radius: 8px;
  background: var(--bg-soft);
}

.evidence-title-row {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  align-items: flex-start;
}

.evidence-title-row h4 {
  margin: 0;
  font-size: 14px;
  color: var(--text-primary);
}

.evidence-item p {
  margin: 8px 0 0;
  line-height: 1.6;
  color: var(--text-secondary);
}

.evidence-item dl {
  margin: 12px 0 0;
  display: grid;
  grid-template-columns: 72px 1fr;
  gap: 6px 10px;
  font-size: 12px;
}

.evidence-item dt {
  color: var(--text-secondary);
}

.evidence-item dd {
  margin: 0;
  color: var(--text-primary);
}

.evidence-actions {
  margin-top: 12px;
  display: flex;
  justify-content: flex-end;
}
</style>
