<template>
  <!-- Account menu groups profile actions and role-specific shortcuts behind one stable trigger. -->
  <n-dropdown trigger="click" :options="menuOptions" @select="$emit('command', $event)">
    <button class="user-dropdown" type="button" aria-label="打开用户菜单" title="打开用户菜单">
      <n-avatar v-if="avatarUrl" :size="32" :src="avatarUrl" class="user-avatar" />
      <n-avatar v-else :size="32" class="user-avatar">
        {{ avatarText }}
      </n-avatar>
      <span class="user-name">{{ displayName }}</span>
      <AppIcon name="ChevronDown" class="dropdown-arrow" />
    </button>
  </n-dropdown>
</template>

<script setup lang="ts">
/**
 * 顶栏用户菜单。
 *
 * :Project: adaptive-edu
 * :File: LayoutUserMenu.vue
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import { computed } from 'vue'
import { NAvatar, NDropdown, type DropdownOption } from 'naive-ui'

import AppIcon from '@/components/common/AppIcon.vue'
import { useThemeStore, type ThemePreference } from '@/stores/theme'
import { renderIcon } from '@/theme/icons'

const props = withDefaults(defineProps<{
  avatarUrl?: string | null
  avatarText?: string
  displayName?: string
  userRole?: string
}>(), {
  avatarUrl: null,
  avatarText: '',
  displayName: '用户',
  userRole: ''
})

defineEmits<{
  command: [command: string]
}>()

const themeStore = useThemeStore()

const themeLabels: Record<ThemePreference, string> = {
  light: '亮色',
  dark: '暗色',
  system: '跟随系统'
}

const themeOptions = computed<DropdownOption[]>(() => [
  { label: '亮色', key: 'theme:light', icon: renderIcon('ThemeLight') },
  { label: '暗色', key: 'theme:dark', icon: renderIcon('ThemeDark') },
  { label: '跟随系统', key: 'theme:system', icon: renderIcon('ThemeSystem') }
])

const menuOptions = computed<DropdownOption[]>(() => {
  const options: DropdownOption[] = [
    { label: '个人信息', key: 'profile', icon: renderIcon('User') },
    { label: '个人设置', key: 'settings', icon: renderIcon('Setting') },
    {
      label: `外观主题：${themeLabels[themeStore.preference]}`,
      key: 'theme',
      icon: renderIcon(themeStore.resolvedMode === 'dark' ? 'ThemeDark' : 'ThemeLight'),
      children: themeOptions.value
    }
  ]

  if (props.userRole === 'admin') {
    options.push({ label: '系统设置', key: 'system-settings', icon: renderIcon('Settings') })
  }

  options.push(
    { type: 'divider', key: 'divider' },
    { label: '退出登录', key: 'logout', icon: renderIcon('SignOut') }
  )

  return options
})
</script>

<style scoped>
/* Rounded container keeps the header action visually lightweight next to course switching. */
.user-dropdown {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px 6px 10px;
  border-radius: 999px;
  cursor: pointer;
  border: 1px solid var(--border-light);
  background: var(--bg-elevated);
  color: inherit;
  font: inherit;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.6);
  transition: all 0.3s;
}

.user-dropdown:hover {
  background: var(--bg-soft-alt);
}

.user-avatar {
  /* Fallback initials need the same emphasis as uploaded avatars. */
  background: var(--primary-color);
  color: #fff;
  font-weight: 600;
}

.user-name {
  font-size: 14px;
  color: var(--text-primary);
  font-weight: 700;
}

.dropdown-arrow {
  color: var(--text-secondary);
}

</style>
