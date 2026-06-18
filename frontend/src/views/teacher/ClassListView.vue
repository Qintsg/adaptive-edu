<template>
  <div class="class-list-view">
    <n-card class="page-header" shadow="never">
      <div class="header-content">
        <h2>班级管理</h2>
        <n-button type="primary" @click="openCreateDialog">
          <template #icon>
            <AppIcon name="Plus" />
          </template>
          创建班级
        </n-button>
      </div>
    </n-card>

    <n-spin :show="loading">
      <n-grid v-if="classes.length" :cols="3" :x-gap="20" :y-gap="20" responsive="screen">
        <n-grid-item v-for="classItem in classes" :key="classItem.id">
          <n-card class="class-card" shadow="hover" @click="viewClass(classItem)">
            <div class="class-header">
              <div class="class-avatar">{{ classItem.name.charAt(0) }}</div>
              <div class="class-info">
                <h3>{{ classItem.name }}</h3>
                <p>{{ classItem.courseName || '未关联课程' }}</p>
              </div>
            </div>
            <div class="class-stats">
              <div class="class-stat">
                <AppIcon name="User" :size="16" />
                <span>{{ classItem.studentCount }} 名学生</span>
              </div>
              <div v-if="classItem.inviteCode" class="class-stat">
                <AppIcon name="Key" :size="16" />
                <span>邀请码：{{ classItem.inviteCode }}</span>
              </div>
            </div>
          </n-card>
        </n-grid-item>
      </n-grid>

      <n-card v-else class="empty-card" shadow="never">
        <n-empty description="暂无班级">
          <n-button type="primary" @click="openCreateDialog">创建第一个班级</n-button>
        </n-empty>
      </n-card>
    </n-spin>

    <n-modal
      v-model:show="showCreateDialog"
      preset="card"
      title="创建班级"
      :style="{ width: '420px', maxWidth: 'calc(100vw - 32px)' }"
      @after-leave="resetCreateForm"
    >
      <n-form ref="classFormRef" :model="createForm" :rules="classRules" label-placement="top">
        <n-form-item label="班级名称" path="name">
          <n-input v-model:value="createForm.name" placeholder="请输入班级名称" />
        </n-form-item>
        <n-form-item label="关联课程" path="courseId">
          <n-select
            v-model:value="createForm.courseId"
            placeholder="请选择课程"
            :options="courseOptions"
            filterable
          />
        </n-form-item>
      </n-form>
      <template #footer>
        <div class="modal-footer">
          <n-button @click="showCreateDialog = false">取消</n-button>
          <n-button type="primary" :loading="createLoading" @click="createClass">创建</n-button>
        </div>
      </template>
    </n-modal>
  </div>
</template>

<script setup lang="ts">
/**
 * 教师端班级列表视图。
 *
 * :Project: adaptive-edu
 * :File: ClassListView.vue
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import { computed, onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import type { FormInst, FormRules, SelectOption } from 'naive-ui'

import AppIcon from '@/components/common/AppIcon.vue'
import { appMessage } from '@/utils/feedback'
import {
  createClass as apiCreateClass,
  getMyClasses,
  type TeacherClassPayload
} from '@/api/teacher/class'
import {
  getMyCourses,
  type TeacherCoursePayload
} from '@/api/teacher/course'
import { extractList, normalizeIdentifier, normalizeNumber, normalizeText, type Identifier } from './teacherViewUtils'

interface ClassCardRow {
  id: Identifier
  name: string
  courseName: string
  studentCount: number
  inviteCode: string
}

interface CourseOptionRow {
  id: Identifier
  name: string
}

interface CreateClassForm {
  name: string
  courseId: Identifier | null
}

const router = useRouter()
const loading = ref(true)
const classes = ref<ClassCardRow[]>([])
const courses = ref<CourseOptionRow[]>([])
const showCreateDialog = ref(false)
const createLoading = ref(false)
const classFormRef = ref<FormInst | null>(null)
const createForm = reactive<CreateClassForm>({ name: '', courseId: null })

const classRules: FormRules = {
  name: { required: true, message: '请输入班级名称', trigger: ['input', 'blur'] },
  courseId: { required: true, message: '请选择关联课程', trigger: ['change', 'blur'] }
}

const courseOptions = computed<SelectOption[]>(() => courses.value.map(course => ({
  label: course.name,
  value: course.id
})))

/**
 * 收敛班级卡片数据。
 *
 * :param value: 后端班级 payload。
 * :param index: 回退序号。
 * :returns: 班级卡片行。
 */
function normalizeClassSummary(value: TeacherClassPayload, index: number): ClassCardRow {
  return {
    id: normalizeIdentifier(value.class_id ?? value.id, index) ?? index,
    name: normalizeText(value.class_name ?? value.name) || '未命名班级',
    courseName: normalizeText(value.course_name),
    studentCount: normalizeNumber(value.student_count),
    inviteCode: normalizeText(value.invite_code)
  }
}

/**
 * 收敛课程选项。
 *
 * :param value: 后端课程 payload。
 * :param index: 回退序号。
 * :returns: 课程选项。
 */
function normalizeCourseSummary(value: TeacherCoursePayload, index: number): CourseOptionRow {
  return {
    id: normalizeIdentifier(value.course_id ?? value.id, index) ?? index,
    name: normalizeText(value.course_name ?? value.name) || '未命名课程'
  }
}

/**
 * 加载班级列表。
 *
 * :returns: 无返回值。
 */
async function loadClasses(): Promise<void> {
  loading.value = true
  try {
    const response = await getMyClasses()
    classes.value = extractList(response, ['classes', 'results'])
      .map((classItem, index) => normalizeClassSummary(classItem as TeacherClassPayload, index))
  } catch (error) {
    console.error('获取班级列表失败:', error)
    appMessage.error('获取班级列表失败')
  } finally {
    loading.value = false
  }
}

/**
 * 加载课程选项。
 *
 * :returns: 无返回值。
 */
async function loadCourses(): Promise<void> {
  try {
    const response = await getMyCourses({ page: 1, page_size: 100, size: 100 })
    courses.value = extractList(response, ['courses', 'results'])
      .map((courseItem, index) => normalizeCourseSummary(courseItem as TeacherCoursePayload, index))
  } catch (error) {
    console.error('获取课程列表失败:', error)
  }
}

/**
 * 打开创建弹窗。
 *
 * :returns: 无返回值。
 */
function openCreateDialog(): void {
  showCreateDialog.value = true
}

/**
 * 重置创建表单。
 *
 * :returns: 无返回值。
 */
function resetCreateForm(): void {
  createForm.name = ''
  createForm.courseId = null
  classFormRef.value?.restoreValidation()
}

/**
 * 查看班级详情。
 *
 * :param classItem: 班级卡片行。
 * :returns: 无返回值。
 */
function viewClass(classItem: ClassCardRow): void {
  void router.push(`/teacher/classes/${classItem.id}`)
}

/**
 * 创建班级。
 *
 * :returns: 无返回值。
 */
async function createClass(): Promise<void> {
  await classFormRef.value?.validate()
  const className = normalizeText(createForm.name)
  if (!className || !createForm.courseId) return

  createLoading.value = true
  try {
    await apiCreateClass({
      class_name: className,
      course_id: createForm.courseId
    })
    appMessage.success('班级创建成功')
    showCreateDialog.value = false
    await loadClasses()
  } catch (error) {
    console.error('创建班级失败:', error)
    appMessage.error('创建班级失败')
  } finally {
    createLoading.value = false
  }
}

onMounted(() => {
  void loadClasses()
  void loadCourses()
})
</script>

<style scoped>
.page-header {
  margin-bottom: 24px;
}

.header-content {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
}

.header-content h2 {
  margin: 0;
  font-size: 20px;
}

.class-card {
  cursor: pointer;
  transition: transform 0.2s ease, box-shadow 0.2s ease;
}

.class-card:hover {
  transform: translateY(-2px);
}

.class-header {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-bottom: 16px;
}

.class-avatar {
  width: 52px;
  height: 52px;
  background: var(--fl-color-brand-background);
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  font-size: 22px;
  font-weight: 600;
  flex-shrink: 0;
}

.class-info h3 {
  margin: 0 0 4px;
  font-size: 16px;
  color: var(--fl-color-neutral-foreground-1);
}

.class-info p {
  margin: 0;
  font-size: 13px;
  color: var(--fl-color-neutral-foreground-3);
}

.class-stats {
  display: flex;
  gap: 20px;
  padding-top: 12px;
  border-top: 1px solid var(--fl-color-stroke-1);
  flex-wrap: wrap;
}

.class-stat {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 13px;
  color: var(--fl-color-neutral-foreground-2);
}

.empty-card {
  margin-top: 8px;
}

.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
}
</style>
