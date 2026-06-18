<template>
  <div class="empty-layout">
    <router-view v-slot="{ Component, route }">
      <transition name="empty-fade" mode="out-in">
        <component :is="Component" :key="route.path" />
      </transition>
    </router-view>
  </div>
</template>

<script setup lang="ts">
/**
 * 空布局组件。
 *
 * :Project: adaptive-edu
 * :File: EmptyLayout.vue
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
</script>

<style scoped>
.empty-layout {
  min-height: 100vh;
  width: 100%;
  background: var(--bg-page);
}

/* 页面切换动画 */
.empty-fade-enter-active,
.empty-fade-leave-active {
  transition: opacity 0.3s ease;
}

.empty-fade-enter-from,
.empty-fade-leave-to {
  opacity: 0;
}
</style>
