<template>
  <div class="not-found-view">
    <div class="not-found-content">
      <div class="error-code">404</div>
      <h1 class="error-title">页面不存在</h1>
      <p class="error-desc">抱歉，您访问的页面不存在或已被移除</p>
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
    
    <!-- 装饰背景 -->
    <div class="decoration">
      <div class="circle circle-1"></div>
      <div class="circle circle-2"></div>
      <div class="circle circle-3"></div>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * 404 页面未找到组件。
 *
 * :Project: adaptive-edu
 * :File: NotFoundView.vue
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import { useRouter } from 'vue-router'
import { useUserStore } from '@/stores/user'
import AppIcon from '@/components/common/AppIcon.vue'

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
.not-found-view {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--bg-page);
  position: relative;
  overflow: hidden;
}

.not-found-content {
  text-align: center;
  z-index: 1;
}

.error-code {
  font-size: 160px;
  font-weight: 900;
  background: linear-gradient(135deg, var(--primary-color), var(--primary-light));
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
  border-radius: 8px;
}

/* 装饰元素 */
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
  right: -100px;
}

.circle-2 {
  width: 300px;
  height: 300px;
  bottom: -50px;
  left: -50px;
}

.circle-3 {
  width: 200px;
  height: 200px;
  top: 50%;
  left: 10%;
}

/* 响应式 */
@media (max-width: 768px) {
  .error-code {
    font-size: 100px;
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
