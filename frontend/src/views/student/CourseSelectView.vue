<template>
  <div class="course-select-view">
    <main class="main-container">
      <header class="page-header">
        <div class="header-content">
          <n-icon class="header-icon">
            <Collection />
          </n-icon>
          <h1>选择学习课程</h1>
          <p>请选择您要学习的课程，开启个性化学习之旅</p>
        </div>
      </header>

      <section class="course-content">
        <div v-if="loading" class="loading-container">
          <n-skeleton
            v-for="index in 3"
            :key="index"
            text
            :repeat="3"
            animated
            class="course-skeleton"
          />
        </div>

        <div v-else-if="courses.length === 0" class="empty-state">
          <n-empty description="暂无可选课程，请先使用老师提供的邀请码加入班级。" :image-size="200">
            <template #extra>
              <n-button type="primary" size="large" :loading="joiningClass" @click="showJoinDialog = true">
                加入班级
              </n-button>
            </template>
          </n-empty>
        </div>

        <div v-else class="course-browser">
          <section v-if="canContinueLastCourse && lastCourse" class="continue-strip" aria-label="继续上次课程">
            <div class="continue-copy">
              <span class="continue-label">继续上次课程</span>
              <strong>{{ lastCourse.name }}</strong>
              <span>{{ lastCourse.className || '未关联班级' }} · {{ formatProgressPercent(lastCourse.progressRate) }}%</span>
            </div>
            <n-button type="primary" secondary round @click="continueLastCourse">
              继续学习
              <template #icon>
                <n-icon><ArrowRight /></n-icon>
              </template>
            </n-button>
          </section>

          <section class="filter-bar" aria-label="课程筛选">
            <n-input
              v-model:value="searchKeyword"
              clearable
              placeholder="搜索课程、班级、教师"
              class="search-input"
              aria-label="搜索课程"
            >
              <template #prefix>
                <n-icon><Search /></n-icon>
              </template>
            </n-input>
            <n-select
              v-model:value="termFilter"
              :options="termOptions"
              class="term-select"
              aria-label="按学期筛选"
            >
              <template #arrow>
                <n-icon><Filter /></n-icon>
              </template>
            </n-select>
            <n-button v-if="hasFilter" quaternary @click="resetFilters">清除筛选</n-button>
          </section>

          <n-empty
            v-if="filteredCourses.length === 0"
            description="没有找到匹配的课程，请调整搜索关键词或学期筛选。"
            class="filter-empty"
          >
            <template #extra>
              <n-button secondary @click="resetFilters">清除筛选</n-button>
            </template>
          </n-empty>

          <div v-else class="course-grid">
            <button
              v-for="course in filteredCourses"
              :key="course.selectionKey"
              type="button"
              class="course-card-wrapper"
              :class="{ 'is-selected': isSelected(course) }"
              :aria-pressed="isSelected(course)"
              :aria-label="`选择课程 ${course.name}`"
            @click="handleSelectCourse(course)"
            >
              <n-card class="course-card" shadow="hover" :body-style="{ padding: '0px' }">
                <div class="card-cover" :style="getCoverStyle(course)">
                  <div class="course-icon">
                    <n-icon>
                      <Reading />
                    </n-icon>
                  </div>
                  <div v-if="isSelected(course)" class="check-mark">
                    <n-icon>
                      <Check />
                    </n-icon>
                  </div>
                </div>
                <div class="card-content">
                  <div class="course-title-row">
                    <h3 class="course-name">{{ course.name }}</h3>
                    <n-tag v-if="isSelected(course)" size="small" type="success" :bordered="false">已选</n-tag>
                  </div>
                  <div class="course-meta">
                    <n-tag size="small" type="info" :bordered="false">{{ course.term }}</n-tag>
                    <n-tag v-if="course.classId" size="small" :bordered="false">{{ course.className }}</n-tag>
                  </div>
                  <dl class="course-stats">
                    <div>
                      <dt>知识点</dt>
                      <dd>{{ course.knowledgeCount }}</dd>
                    </div>
                    <div>
                      <dt>资源</dt>
                      <dd>{{ course.resourceCount }}</dd>
                    </div>
                    <div>
                      <dt>进度</dt>
                      <dd>{{ formatProgressPercent(course.progressRate) }}%</dd>
                    </div>
                  </dl>
                  <n-progress
                    type="line"
                    :percentage="formatProgressPercent(course.progressRate)"
                    :show-indicator="false"
                    processing
                  />
                  <div class="course-footer">
                    <span>{{ course.teacherName || '未设置教师' }}</span>
                    <span>{{ course.completedNodes }}/{{ course.totalNodes }} 节点</span>
                  </div>
                </div>
              </n-card>
            </button>
          </div>
        </div>
      </section>

      <footer class="page-footer">
        <div class="action-bar">
          <n-button
            type="primary"
            size="large"
            class="submit-btn"
            :disabled="!selectedCourseKey"
            :loading="submitting"
            round
            @click="confirmSelect"
          >
            {{ selectedCourse ? `进入 ${selectedCourse.name}` : '确认并进入课程' }}
            <template #icon>
              <n-icon><ArrowRight /></n-icon>
            </template>
          </n-button>
        </div>
      </footer>
    </main>

    <n-modal
      v-model:show="showJoinDialog"
      preset="card"
      title="加入班级"
      :mask-closable="!joiningClass"
      :style="{ width: '400px', maxWidth: 'calc(100vw - 32px)' }"
    >
      <n-form :model="joinForm" label-placement="top" @submit.prevent="handleJoinClass">
        <n-form-item label="邀请码">
          <n-input
            v-model:value="joinForm.invitationCode"
            placeholder="请输入班级邀请码"
            clearable
            maxlength="20"
            @keyup.enter="handleJoinClass"
          />
        </n-form-item>
      </n-form>
      <template #footer>
        <div class="modal-footer">
          <n-button :disabled="joiningClass" @click="showJoinDialog = false">取消</n-button>
          <n-button
            type="primary"
            :loading="joiningClass"
            :disabled="!normalizeText(joinForm.invitationCode)"
            @click="handleJoinClass"
          >
            加入
          </n-button>
        </div>
      </template>
    </n-modal>
  </div>
</template>

<script setup lang="ts">
/**
 * 课程选择视图。
 *
 * :Project: adaptive-edu
 * :File: CourseSelectView.vue
 * :Author: Qintsg
 * :Date: 2026-06-13
 */
import {
  NButton,
  NCard,
  NEmpty,
  NForm,
  NFormItem,
  NIcon,
  NInput,
  NModal,
  NProgress,
  NSelect,
  NSkeleton,
  NTag
} from 'naive-ui'
import {
  ArrowRight24Regular as ArrowRight,
  BookOpen24Regular as Reading,
  Checkmark24Regular as Check,
  Collections24Regular as Collection,
  Filter24Regular as Filter,
  Search24Regular as Search
} from '@vicons/fluent'

import { useCourseSelectView } from './course-select/useCourseSelectView'

const {
  canContinueLastCourse,
  confirmSelect,
  continueLastCourse,
  courses,
  filteredCourses,
  formatProgressPercent,
  getCoverStyle,
  handleJoinClass,
  handleSelectCourse,
  hasFilter,
  isSelected,
  joinForm,
  joiningClass,
  lastCourse,
  loading,
  normalizeText,
  resetFilters,
  searchKeyword,
  selectedCourseKey,
  selectedCourse,
  showJoinDialog,
  submitting,
  termFilter,
  termOptions
} = useCourseSelectView()
</script>

<style scoped src="./CourseSelectView.css"></style>
