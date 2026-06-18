<template>
  <div v-if="selectedCount > 0" class="admin-table-batch-bar">
    <n-text depth="2">已选 {{ selectedCount }} 项</n-text>
    <n-space size="small" align="center">
      <slot />
      <n-button size="small" text @click="$emit('clear')">清空选择</n-button>
    </n-space>
  </div>
</template>

<script setup lang="ts">
/**
 * 管理端列表批量选择栏。
 *
 * :Project: adaptive-edu
 * :File: AdminTableBatchBar.vue
 * :Author: Qintsg
 * :Date: 2026-06-17
 */
defineProps<{
  selectedCount: number
}>()

defineEmits<{
  clear: []
}>()
</script>

<style scoped>
.admin-table-batch-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 12px;
  margin-bottom: 12px;
  border: 1px solid var(--border-light);
  border-radius: 8px;
  background: var(--bg-soft);
}

@media (max-width: 720px) {
  .admin-table-batch-bar {
    align-items: flex-start;
    flex-direction: column;
  }
}
</style>
