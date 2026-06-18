<template>
  <div class="class-detail-view">
    <n-page-header @back="goBack">
      <template #content>
        <span class="page-title">{{ classInfo.name || '班级详情' }}</span>
      </template>
    </n-page-header>

    <n-spin :show="loading">
      <n-card class="class-info-card" shadow="hover">
        <div class="class-header">
          <div class="class-avatar">{{ (classInfo.name || '班').charAt(0) }}</div>
          <div class="class-info">
            <h2>{{ classInfo.name }}</h2>
            <p>课程：{{ classInfo.courseName }}</p>
          </div>
        </div>

        <n-descriptions :column="2" bordered>
          <n-descriptions-item label="教师">{{ classInfo.teacherName }}</n-descriptions-item>
          <n-descriptions-item label="学生人数">{{ classInfo.studentCount }} 人</n-descriptions-item>
          <n-descriptions-item label="创建时间">{{ classInfo.createdAt }}</n-descriptions-item>
          <n-descriptions-item label="班级状态">
            <n-tag :type="classInfo.status === 'active' ? 'success' : 'info'">
              {{ classInfo.status === 'active' ? '进行中' : '已结束' }}
            </n-tag>
          </n-descriptions-item>
        </n-descriptions>
      </n-card>
    </n-spin>

    <n-card class="announcements-card" shadow="hover">
      <template #header>
        <span>班级公告</span>
      </template>
      <n-empty v-if="announcements.length === 0" description="暂无公告" />
      <div v-else class="announcement-list">
        <div v-for="item in announcements" :key="item.id" class="announcement-item">
          <div class="announcement-title">{{ item.title }}</div>
          <div class="announcement-content">{{ item.content }}</div>
          <div class="announcement-time">{{ item.createdAt }}</div>
        </div>
      </div>
    </n-card>
  </div>
</template>

<script setup lang="ts">
/**
 * 学生端班级详情视图。
 *
 * :Project: adaptive-edu
 * :File: ClassDetailView.vue
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import { onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { getClassDetail } from '@/api/student/class'
import { appMessage } from '@/utils/feedback'
import { asRecord, extractList, formatDate, normalizeNumber, normalizeText, type Identifier } from './studentViewUtils'

interface ClassInfo {
  name: string
  courseName: string
  teacherName: string
  studentCount: number
  createdAt: string
  status: string
}

interface AnnouncementItem {
  id: Identifier
  title: string
  content: string
  createdAt: string
}

const props = withDefaults(defineProps<{
  classId?: string
}>(), {
  classId: ''
})

const router = useRouter()
const route = useRoute()
const loading = ref(false)
const classInfo = ref<ClassInfo>({
  name: '',
  courseName: '',
  teacherName: '',
  studentCount: 0,
  createdAt: '',
  status: 'active'
})
const announcements = ref<AnnouncementItem[]>([])

/**
 * 收敛公告。
 *
 * :param value: 公告原始数据。
 * :param index: 回退下标。
 * :returns: 公告模型。
 */
function normalizeAnnouncement(value: unknown, index: number): AnnouncementItem {
  const announcement = asRecord(value)
  return {
    id: normalizeText(announcement.id) || index,
    title: normalizeText(announcement.title) || `公告 ${index + 1}`,
    content: normalizeText(announcement.content) || '-',
    createdAt: formatDate(announcement.created_at ?? announcement.createdAt)
  }
}

/**
 * 收敛课程名称列表。
 *
 * :param value: 课程列表。
 * :returns: 课程名称文本。
 */
function normalizeCourseNames(value: unknown): string {
  return extractList(value, [])
    .map(course => normalizeText(asRecord(course).course_name ?? asRecord(course).name))
    .filter(Boolean)
    .join('、')
}

/**
 * 收敛班级详情。
 *
 * :param value: 班级详情响应。
 * :returns: 班级详情视图模型。
 */
function normalizeClassDetail(value: unknown): {
  classInfo: ClassInfo
  announcements: AnnouncementItem[]
} {
  const detail = asRecord(value)
  const teacherInfo = asRecord(detail.teacher)

  return {
    classInfo: {
      name: normalizeText(detail.class_name ?? detail.name) || '班级详情',
      courseName: normalizeText(detail.course_name) || normalizeCourseNames(detail.courses) || '-',
      teacherName: normalizeText(detail.teacher_name ?? teacherInfo.username ?? teacherInfo.name) || '-',
      studentCount: normalizeNumber(detail.student_count),
      createdAt: formatDate(detail.created_at),
      status: normalizeText(detail.status) || 'active'
    },
    announcements: extractList(detail.announcements, [])
      .map((announcement, index) => normalizeAnnouncement(announcement, index))
  }
}

/**
 * 返回上一页。
 *
 * :returns: 无返回值。
 */
function goBack(): void {
  void router.push('/student/classes')
}

/**
 * 加载班级详情。
 *
 * :returns: 无返回值。
 */
async function loadClassDetail(): Promise<void> {
  const id = props.classId || route.params.classId
  if (!id) {
    appMessage.error('班级ID不存在')
    goBack()
    return
  }

  loading.value = true
  try {
    const detail = normalizeClassDetail(await getClassDetail(String(id)))
    classInfo.value = detail.classInfo
    announcements.value = detail.announcements
  } catch (error) {
    console.error('获取班级详情失败:', error)
    appMessage.error('获取班级详情失败')
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  void loadClassDetail()
})
</script>

<style scoped>
.class-detail-view {
  padding: 0;
}

.page-title {
  font-size: 18px;
  font-weight: 600;
}

.class-info-card {
  margin-top: 20px;
}

.class-header {
  display: flex;
  align-items: center;
  gap: 20px;
  margin-bottom: 24px;
}

.class-avatar {
  width: 64px;
  height: 64px;
  background: var(--primary-color);
  border-radius: 16px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  font-size: 28px;
  font-weight: 600;
}

.class-info h2 {
  margin: 0 0 8px;
  font-size: 24px;
  color: var(--text-primary);
}

.class-info p {
  margin: 0;
  font-size: 14px;
  color: var(--text-secondary);
}

.announcements-card {
  margin-top: 20px;
}

.announcement-list {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.announcement-item {
  padding: 16px;
  background: var(--bg-soft);
  border-radius: 10px;
  transition: all 0.3s ease;
  border-left: 3px solid transparent;
}

.announcement-item:hover {
  background: var(--bg-hover);
  border-left-color: var(--primary-color);
  transform: translateX(4px);
}

.announcement-title {
  font-size: 16px;
  font-weight: 600;
  color: var(--text-primary);
  margin-bottom: 8px;
}

.announcement-content {
  font-size: 14px;
  color: var(--text-secondary);
  line-height: 1.6;
  margin-bottom: 8px;
}

.announcement-time {
  font-size: 12px;
  color: var(--text-tertiary);
}
</style>
