<template>
  <aside class="assessment-navigator">
    <n-card v-if="!isMobile" class="assessment-navigator__card" shadow="hover">
      <template #header>
        <div class="assessment-navigator__header">
          <span>答题卡</span>
          <span class="assessment-navigator__stats">已答 {{ answeredCount }} / {{ total }}</span>
        </div>
      </template>
      <div class="assessment-navigator__grid">
        <button
          v-for="item in items"
          :key="item.index"
          type="button"
          class="assessment-navigator__cell"
          :class="cellClass(item)"
          :aria-label="`第 ${item.index + 1} 题`"
          @click="$emit('go', item.index)"
        >
          {{ item.index + 1 }}
        </button>
      </div>
      <AssessmentAnswerLegend />
    </n-card>

    <div v-else class="assessment-navigator__mobile">
      <n-button block secondary type="primary" @click="showDrawer = true">
        <template #icon>
          <AppIcon name="AppsList" />
        </template>
        答题卡 · 已答 {{ answeredCount }} / {{ total }}
      </n-button>
      <n-drawer v-model:show="showDrawer" placement="bottom" height="64vh">
        <n-drawer-content title="答题卡">
          <div class="assessment-navigator__grid assessment-navigator__grid--mobile">
            <button
              v-for="item in items"
              :key="item.index"
              type="button"
              class="assessment-navigator__cell"
              :class="cellClass(item)"
              :aria-label="`第 ${item.index + 1} 题`"
              @click="selectFromDrawer(item.index)"
            >
              {{ item.index + 1 }}
            </button>
          </div>
          <AssessmentAnswerLegend />
        </n-drawer-content>
      </n-drawer>
    </div>
  </aside>
</template>

<script setup lang="ts">
/**
 * 测评答题卡导航组件。
 *
 * :Project: adaptive-edu
 * :File: AssessmentAnswerNavigator.vue
 * :Author: Qintsg
 * :Date: 2026-06-13
 */
import { defineComponent, h, ref } from 'vue'
import { NButton, NCard, NDrawer, NDrawerContent } from 'naive-ui'

import AppIcon from '@/components/common/AppIcon.vue'
import { useBreakpoint } from '@/composables/useBreakpoint'

export interface AssessmentNavigationItem {
  index: number
  answered: boolean
  marked: boolean
}

const props = defineProps<{
  items: AssessmentNavigationItem[]
  total: number
  answeredCount: number
  currentIndex: number
}>()

const emit = defineEmits<{
  go: [index: number]
}>()

const showDrawer = ref(false)
const { isMobile } = useBreakpoint()

const AssessmentAnswerLegend = defineComponent({
  name: 'AssessmentAnswerLegend',
  setup() {
    return () => h('div', { class: 'assessment-navigator__legend' }, [
      h('span', { class: 'assessment-navigator__legend-item' }, [
        h('i', { class: 'assessment-navigator__legend-dot assessment-navigator__legend-dot--active' }),
        '当前'
      ]),
      h('span', { class: 'assessment-navigator__legend-item' }, [
        h('i', { class: 'assessment-navigator__legend-dot assessment-navigator__legend-dot--answered' }),
        '已答'
      ]),
      h('span', { class: 'assessment-navigator__legend-item' }, [
        h('i', { class: 'assessment-navigator__legend-dot assessment-navigator__legend-dot--marked' }),
        '已标记'
      ]),
      h('span', { class: 'assessment-navigator__legend-item' }, [
        h('i', { class: 'assessment-navigator__legend-dot' }),
        '未答'
      ])
    ])
  }
})

/**
 * 生成答题卡单元格状态类名。
 *
 * :param item: 导航项。
 * :returns: 状态类名对象。
 */
function cellClass(item: AssessmentNavigationItem): Record<string, boolean> {
  return {
    'is-active': item.index === props.currentIndex,
    'is-answered': item.answered,
    'is-marked': item.marked
  }
}

/**
 * 移动端抽屉内选择题号。
 *
 * :param index: 题目序号。
 * :returns: 无返回值。
 */
function selectFromDrawer(index: number): void {
  emit('go', index)
  showDrawer.value = false
}
</script>

<style scoped>
.assessment-navigator {
  width: 260px;
  flex-shrink: 0;
  position: sticky;
  top: 20px;
}

.assessment-navigator__header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  font-size: 14px;
}

.assessment-navigator__stats {
  font-size: 12px;
  color: var(--text-secondary);
}

.assessment-navigator__grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(36px, 1fr));
  gap: 8px;
  margin-bottom: 16px;
}

.assessment-navigator__grid--mobile {
  grid-template-columns: repeat(auto-fill, minmax(42px, 1fr));
}

.assessment-navigator__cell {
  width: 36px;
  height: 36px;
  border-radius: 6px;
  border: 1px solid var(--border-secondary);
  color: var(--text-secondary);
  background: var(--bg-card);
  cursor: pointer;
  transition: all 0.2s ease;
}

.assessment-navigator__grid--mobile .assessment-navigator__cell {
  width: 42px;
  height: 42px;
}

.assessment-navigator__cell:hover {
  border-color: var(--color-primary);
  color: var(--color-primary);
}

.assessment-navigator__cell.is-active {
  background: var(--color-primary);
  border-color: var(--color-primary);
  color: #fff;
}

.assessment-navigator__cell.is-answered:not(.is-active) {
  background: var(--color-success);
  border-color: var(--color-success);
  color: #fff;
}

.assessment-navigator__cell.is-marked:not(.is-active) {
  box-shadow: inset 0 0 0 2px var(--color-warning);
}

.assessment-navigator__legend {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  font-size: 12px;
  color: var(--text-secondary);
}

.assessment-navigator__legend-item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.assessment-navigator__legend-dot {
  width: 10px;
  height: 10px;
  border-radius: 3px;
  border: 1px solid var(--border-secondary);
  background: var(--bg-card);
}

.assessment-navigator__legend-dot--active {
  background: var(--color-primary);
  border-color: var(--color-primary);
}

.assessment-navigator__legend-dot--answered {
  background: var(--color-success);
  border-color: var(--color-success);
}

.assessment-navigator__legend-dot--marked {
  border-color: var(--color-warning);
  box-shadow: inset 0 0 0 2px var(--color-warning);
}

.assessment-navigator__mobile {
  width: 100%;
}

@media (max-width: 767px) {
  .assessment-navigator {
    width: 100%;
    position: static;
    order: -1;
  }
}
</style>
