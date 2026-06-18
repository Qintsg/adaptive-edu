<template>
  <!-- Sidebar reads its structure from the user store so role changes update navigation centrally. -->
  <n-scrollbar class="menu-scrollbar" content-class="scrollbar-wrapper">
    <n-menu
      :value="activeMenu"
      class="sidebar-menu"
      :collapsed="isCollapse"
      :collapsed-width="48"
      :collapsed-icon-size="22"
      :options="menuOptions"
      :indent="18"
      @update:value="handleMenuSelect"
    />
  </n-scrollbar>
</template>

<script setup lang="ts">
/**
 * 角色侧边栏菜单。
 *
 * :Project: adaptive-edu
 * :File: TheSidebar.vue
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { NMenu, NScrollbar, type MenuOption } from 'naive-ui'

import { useUserStore } from '@/stores/user'
import { renderIcon } from '@/theme/icons'

interface SidebarMenuItem {
  index: string
  title: string
  icon?: string
  children?: SidebarMenuItem[]
}

withDefaults(defineProps<{
  isCollapse?: boolean
}>(), {
  isCollapse: false
})

const route = useRoute()
const router = useRouter()
const userStore = useUserStore()
const emit = defineEmits<{
  select: [key: string]
}>()

const menuList = computed(() => userStore.menu as SidebarMenuItem[])
const activeMenu = computed(() => route.path)

/**
 * 将后端菜单映射为 Naive 菜单项。
 *
 * :param items: 后端菜单项。
 * :returns: Naive 菜单项。
 */
function toMenuOptions(items: SidebarMenuItem[] = []): MenuOption[] {
  return items.map(item => ({
    key: item.index,
    label: item.title,
    icon: item.icon ? renderIcon(item.icon) : undefined,
    children: item.children && item.children.length > 0 ? toMenuOptions(item.children) : undefined
  }))
}

const menuOptions = computed(() => toMenuOptions(menuList.value))

/**
 * 处理菜单选择。
 *
 * :param key: 菜单项 key。
 * :returns: 无返回值。
 */
function handleMenuSelect(key: string): void {
  emit('select', key)
  if (key && key !== route.path) {
    void router.push(key)
  }
}
</script>

<style scoped>
/* Remove the stock menu chrome so the sidebar can inherit the shell's custom surface styling. */
.sidebar-menu {
  border-right: none;
  background-color: transparent;
  padding: 16px 12px 20px;
}

.sidebar-menu :deep(.n-menu-item-content),
.sidebar-menu :deep(.n-menu-item-content-header),
.sidebar-menu :deep(.n-submenu-children .n-menu-item-content) {
  min-height: 46px;
  margin-bottom: 6px;
  border-radius: 16px;
  color: var(--sidebar-text);
  font-weight: 600;
  transition: all 0.28s ease;
}

.sidebar-menu :deep(.n-menu-item-content__icon) {
  color: var(--sidebar-icon);
  transition: color 0.28s ease, transform 0.28s ease;
}

.sidebar-menu :deep(.n-menu-item-content.n-menu-item-content--selected) {
  /* Elevated active state makes the current workspace destination scan quickly. */
  color: var(--sidebar-active-text);
  background: var(--sidebar-active-bg);
  box-shadow: 0 12px 24px rgba(15, 108, 189, 0.24);
}

.sidebar-menu :deep(.n-menu-item-content.n-menu-item-content--selected .n-menu-item-content__icon),
.sidebar-menu :deep(.n-menu-item-content.n-menu-item-content--selected .n-menu-item-content-header) {
  color: var(--sidebar-active-text);
  transform: scale(1.04);
}

.sidebar-menu :deep(.n-menu-item-content:hover) {
  background-color: var(--sidebar-hover-bg);
  color: var(--sidebar-text);
  transform: translateX(2px);
}

.sidebar-menu :deep(.n-menu-item-content:hover .n-menu-item-content__icon) {
  color: var(--sidebar-icon);
}

.sidebar-menu :deep(.n-submenu-children) {
  /* Nested menu background creates a clear second level without adding extra separators. */
  background-color: var(--sidebar-submenu-bg);
  border: 1px solid var(--border-light);
  border-radius: 18px;
  margin: 4px 0 10px;
  padding: 6px;
}

.sidebar-menu :deep(.n-menu-item-content--collapsed) {
  /* Collapsed mode centers icons on the actual collapsed menu root, not a nonexistent child wrapper. */
  justify-content: center;
  width: 100%;
  min-width: 0;
  padding-inline: 0 !important;
}

.sidebar-menu :deep(.n-menu-item-content--collapsed .n-menu-item-content__icon) {
  margin: 0 !important;
}

.sidebar-menu :deep(.n-menu-item-content--collapsed:hover) {
  transform: none;
}

.sidebar-menu :deep(.n-menu-item-content__arrow) {
  color: var(--sidebar-text-muted);
}
</style>
