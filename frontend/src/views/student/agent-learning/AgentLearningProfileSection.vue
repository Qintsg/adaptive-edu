<script setup lang="ts">
/**
 * Agent 学习页画像与生成配置区。
 *
 * :Project: adaptive-edu
 * :File: AgentLearningProfileSection.vue
 * :Author: Qintsg
 * :Date: 2026-06-14
 */
import { computed } from 'vue'

import AppIcon from '@/components/common/AppIcon.vue'
import SectionCard from '@/components/common/SectionCard.vue'
import ToolbarRow from '@/components/common/ToolbarRow.vue'
import type { AgentResourceType } from '@/api/student/agent'

import {
  getAgentProfileFieldPrompt,
  getAgentProfileFieldText
} from './agentLearningModels'

const props = defineProps<{
  canGenerate: boolean
  loading: boolean
  missingSlots: string[]
  nextQuestion: string
  profileFields: Array<[string, unknown]>
  profileMessage: string
  resourceTypes: AgentResourceType[]
  target: string
}>()

const emit = defineEmits<{
  extract: []
  generate: []
  fillPrompt: [value: string]
  'update:profileMessage': [value: string]
  'update:resourceTypes': [value: AgentResourceType[]]
  'update:target': [value: string]
}>()

const selectedProfileMessage = computed({
  get: () => props.profileMessage,
  set: (value: string) => emit('update:profileMessage', value)
})
const selectedTarget = computed({
  get: () => props.target,
  set: (value: string) => emit('update:target', value)
})
const selectedResourceTypes = computed({
  get: () => props.resourceTypes,
  set: (value: AgentResourceType[]) => emit('update:resourceTypes', value)
})

const resourceOptions: Array<{ label: string; value: AgentResourceType }> = [
  { label: '讲解', value: 'explanation' },
  { label: '导图', value: 'mindmap' },
  { label: '练习', value: 'quiz' },
  { label: '阅读', value: 'reading' },
  { label: '实操', value: 'coding_case' },
  { label: '脚本', value: 'video_script' }
]

/**
 * 格式化画像字段值。
 *
 * :param value: 画像字段值。
 * :returns: 展示文本。
 */
function formatProfileValue(value: unknown): string {
  if (Array.isArray(value)) {
    return value.map(item => String(item).trim()).filter(Boolean).join('、')
  }
  if (value && typeof value === 'object') {
    return JSON.stringify(value)
  }
  return String(value ?? '').trim()
}
</script>

<template>
  <SectionCard title="学习目标与画像" description="画像字段会参与资源类型、难度和路径绑定建议。">
    <n-form label-placement="top" class="agent-form">
      <n-form-item label="画像描述">
        <n-input
          v-model:value="selectedProfileMessage"
          type="textarea"
          :autosize="{ minRows: 3, maxRows: 6 }"
          maxlength="800"
          show-count
        />
      </n-form-item>
      <n-form-item label="学习目标">
        <n-input v-model:value="selectedTarget" maxlength="300" show-count />
      </n-form-item>
      <n-form-item label="资源类型">
        <n-checkbox-group v-model:value="selectedResourceTypes">
          <n-space>
            <n-checkbox
              v-for="option in resourceOptions"
              :key="option.value"
              :value="option.value"
              :label="option.label"
            />
          </n-space>
        </n-checkbox-group>
      </n-form-item>
    </n-form>

    <n-alert v-if="nextQuestion || missingSlots.length" type="info" title="画像追问" :closable="false" class="profile-alert">
      <p v-if="nextQuestion" class="profile-question">{{ nextQuestion }}</p>
      <div v-if="missingSlots.length" class="profile-missing-tags">
        <n-tag
          v-for="slotName in missingSlots"
          :key="slotName"
          type="info"
          :bordered="false"
          class="profile-missing-tag"
          @click="emit('fillPrompt', getAgentProfileFieldPrompt(slotName))"
        >
          {{ getAgentProfileFieldText(slotName) }}
        </n-tag>
      </div>
    </n-alert>

    <ToolbarRow>
      <template #start>
        <n-button @click="emit('extract')">
          <template #icon><AppIcon name="User" /></template>
          抽取画像
        </n-button>
      </template>
      <template #end>
        <n-button type="primary" :loading="loading" :disabled="!canGenerate" @click="emit('generate')">
          <template #icon><AppIcon name="MagicStick" /></template>
          生成资源包
        </n-button>
      </template>
    </ToolbarRow>

    <div v-if="profileFields.length" class="profile-chips">
      <n-tag v-for="[key, value] in profileFields" :key="key" :bordered="false">
        {{ getAgentProfileFieldText(key) }}：{{ formatProfileValue(value) }}
      </n-tag>
    </div>
  </SectionCard>
</template>

<style scoped>
.agent-form {
  margin-bottom: 14px;
}

.profile-alert {
  margin-bottom: 14px;
}

.profile-question {
  margin: 0 0 10px;
  line-height: 1.6;
}

.profile-missing-tags,
.profile-chips {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}

.profile-missing-tag {
  cursor: pointer;
}
</style>
