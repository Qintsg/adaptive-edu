<template>
  <n-card v-if="hasNodeIntro && !isTestNode" class="intro-card" shadow="hover">
    <template #header>
      <div class="card-header">
        <span>
          <n-icon>
            <MagicStick />
          </n-icon>
          知识点介绍
        </span>
        <n-tag :type="difficultyTagType" size="small">{{ difficultyLabel }}</n-tag>
      </div>
    </template>
    <div class="intro-text markdown-body" v-html="renderMarkdown(nodeIntro.introductionText)"></div>
    <div v-if="nodeIntro.keyConceptList.length" class="key-concepts">
      <n-tag
        v-for="concept in nodeIntro.keyConceptList"
        :key="concept"
        type="info"
        :bordered="false"
        class="concept-tag"
      >
        {{ concept }}
      </n-tag>
    </div>
    <p v-if="nodeIntro.learningTipsText" class="learning-tip">
      <n-icon>
        <InfoFilled />
      </n-icon>
      {{ nodeIntro.learningTipsText }}
    </p>
  </n-card>
  <n-skeleton v-else-if="introLoading && !isTestNode" :rows="2" animated class="intro-skeleton" />
</template>

<script setup lang="ts">
/**
 * 学生任务学习页的知识点介绍卡。
 *
 * :Project: adaptive-edu
 * :File: TaskLearningIntroCard.vue
 * :Author: Qintsg
 * :Date: 2026-06-14
 */
import { Info24Regular as InfoFilled, Wand24Regular as MagicStick } from '@vicons/fluent'

import type { NodeIntroModel } from '../taskLearningModels'

withDefaults(defineProps<{
  hasNodeIntro: boolean
  isTestNode: boolean
  introLoading: boolean
  nodeIntro: NodeIntroModel
  difficultyTagType: 'success' | 'warning' | 'error' | 'info'
  difficultyLabel: string
  renderMarkdown: (content: string) => string
}>(), {
  hasNodeIntro: false,
  isTestNode: false,
  introLoading: false
})
</script>

<style scoped>
.intro-skeleton {
  margin-bottom: 20px;
}
</style>

<style scoped src="../TaskLearningView.css"></style>
