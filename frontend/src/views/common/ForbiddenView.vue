<template>
  <div class="forbidden-view">
    <div class="forbidden-content">
      <div class="error-icon">
        <AppIcon name="Lock" :size="80" />
      </div>
      <div class="error-code">403</div>
      <h1 class="error-title">访问被拒绝</h1>
      <p class="error-desc">抱歉，您没有权限访问此页面</p>
      <div class="error-actions">
        <n-button type="primary" size="large" class="error-button" @click="goHome">
          <template #icon>
            <AppIcon name="House" />
          </template>
          返回首页
        </n-button>
        <n-button size="large" class="error-button" @click="goBack">
          <template #icon>
            <AppIcon name="Back" />
          </template>
          返回上页
        </n-button>
      </div>
    </div>

    <div class="decoration" aria-hidden="true">
      <div class="circle circle-1"></div>
      <div class="circle circle-2"></div>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * 403 无权限访问页面。
 *
 * :Project: adaptive-edu
 * :File: ForbiddenView.vue
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import { useRouter } from 'vue-router'

import AppIcon from '@/components/common/AppIcon.vue'
import { useUserStore } from '@/stores/user'

const router = useRouter()
const userStore = useUserStore()

/**
 * 返回角色首页。
 *
 * :returns: 无返回值。
 */
function goHome(): void {
  if (userStore.isLoggedIn) {
    if (userStore.isAdmin) {
      void router.push({ name: 'AdminDashboard' })
    } else if (userStore.isTeacher) {
      void router.push({ name: 'TeacherDashboard' })
    } else if (userStore.isStudent) {
      void router.push({ name: 'StudentDashboard' })
    } else {
      void router.push('/')
    }
  } else {
    void router.push('/login')
  }
}

/**
 * 返回上一页。
 *
 * :returns: 无返回值。
 */
function goBack(): void {
  void router.back()
}
</script>

<style scoped>
.forbidden-view {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--bg-page);
  position: relative;
  overflow: hidden;
}

.forbidden-content {
  text-align: center;
  z-index: 1;
}

.error-icon {
  color: var(--danger-color);
  margin-bottom: 20px;
}

.error-code {
  font-size: 120px;
  font-weight: 900;
  background: linear-gradient(135deg, var(--danger-color), var(--warning-color));
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
  line-height: 1;
  margin-bottom: 20px;
}

.error-title {
  font-size: 32px;
  font-weight: 600;
  color: var(--text-primary);
  margin: 0 0 16px;
}

.error-desc {
  font-size: 16px;
  color: var(--text-secondary);
  margin: 0 0 40px;
}

.error-actions {
  display: flex;
  gap: 16px;
  justify-content: center;
}

.error-button {
  padding: 12px 32px;
  border-radius: var(--radius-medium);
}

.decoration {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.circle {
  position: absolute;
  border-radius: 50%;
  background: var(--accent-color);
}

.circle-1 {
  width: 400px;
  height: 400px;
  top: -100px;
  left: -100px;
}

.circle-2 {
  width: 300px;
  height: 300px;
  bottom: -100px;
  right: -100px;
}

@media (max-width: 768px) {
  .error-icon {
    transform: scale(0.75);
  }

  .error-code {
    font-size: 80px;
  }

  .error-title {
    font-size: 24px;
  }

  .error-actions {
    flex-direction: column;
    padding: 0 20px;
  }
}
</style>
