<script setup lang="ts">
/**
 * 主题偏好切换控件。
 *
 * :Project: adaptive-edu
 * :File: ThemePreferenceControl.vue
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import { computed } from 'vue'

import AppIcon from '@/components/common/AppIcon.vue'
import { useThemeStore, type ThemePreference } from '@/stores/theme'

const themeStore = useThemeStore()

const options: Array<{
  label: string
  value: ThemePreference
  icon: string
}> = [
  { label: '亮色', value: 'light', icon: 'ThemeLight' },
  { label: '暗色', value: 'dark', icon: 'ThemeDark' },
  { label: '系统', value: 'system', icon: 'ThemeSystem' }
]

const selectedPreference = computed({
  get: () => themeStore.preference,
  set: (value: ThemePreference) => themeStore.setPreference(value)
})
</script>

<template>
  <div class="theme-preference-control" role="group" aria-label="外观主题">
    <button
      v-for="option in options"
      :key="option.value"
      type="button"
      class="theme-option"
      :class="{ 'is-active': selectedPreference === option.value }"
      :aria-pressed="selectedPreference === option.value"
      :aria-label="`切换到${option.label}主题`"
      :title="`切换到${option.label}主题`"
      @click="selectedPreference = option.value"
    >
      <AppIcon :name="option.icon" :size="18" />
      <span class="theme-option__label">{{ option.label }}</span>
    </button>
  </div>
</template>

<style scoped>
.theme-preference-control {
  display: inline-grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 4px;
  padding: 4px;
  border: 1px solid var(--border-light);
  border-radius: var(--radius-round);
  background: var(--bg-elevated);
  box-shadow: var(--shadow-light);
}

.theme-option {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-width: 68px;
  height: 34px;
  padding: 0 10px;
  border: 0;
  border-radius: var(--radius-round);
  color: var(--text-secondary);
  background: transparent;
  cursor: pointer;
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  transition:
    background var(--transition-base),
    color var(--transition-base),
    box-shadow var(--transition-base);
}

.theme-option:hover {
  color: var(--primary-color);
  background: var(--bg-hover);
}

.theme-option.is-active {
  color: var(--primary-color);
  background: var(--accent-color);
  box-shadow: inset 0 0 0 1px var(--border-light);
}

@media (max-width: 480px) {
  .theme-preference-control {
    width: 100%;
  }

  .theme-option {
    min-width: 0;
    padding: 0 8px;
  }

  .theme-option__label {
    display: none;
  }
}
</style>
