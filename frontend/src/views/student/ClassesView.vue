<template>
  <div class="classes-view">
    <n-spin :show="loading">
      <n-card class="page-header" shadow="never">
        <div class="header-content">
          <div>
            <h2>我的班级</h2>
            <p>管理您加入的班级，参与班级学习活动</p>
          </div>
          <n-button type="primary" @click="showJoinDialog = true">
            <template #icon>
              <n-icon><Plus /></n-icon>
            </template>
            加入班级
          </n-button>
        </div>
      </n-card>

      <div class="classes-list">
        <div v-if="classes.length" class="classes-grid">
          <n-card v-for="cls in classes" :key="cls.id" class="class-card" shadow="hover">
            <div class="class-header">
              <div class="class-avatar">
                {{ cls.name ? cls.name.charAt(0) : '?' }}
              </div>
              <div class="class-info">
                <h3>{{ cls.name }}</h3>
                <p>{{ cls.courseName }}</p>
              </div>
            </div>
            <div class="class-meta">
              <span><n-icon><User /></n-icon> {{ cls.studentCount }} 名学生</span>
              <span><n-icon><UserFilled /></n-icon> 教师：{{ cls.teacherName }}</span>
            </div>
            <div class="class-actions">
              <n-button type="primary" text @click="viewClass(cls)">
                进入班级
              </n-button>
              <n-button type="error" text @click="leaveClass(cls)">
                退出班级
              </n-button>
            </div>
          </n-card>
        </div>

        <n-empty v-else description="您还未加入任何班级">
          <n-button type="primary" @click="showJoinDialog = true">使用邀请码加入班级</n-button>
        </n-empty>
      </div>
    </n-spin>

    <n-modal
      v-model:show="showJoinDialog"
      preset="card"
      title="加入班级"
      :mask-closable="!joining"
      :style="{ width: '400px', maxWidth: 'calc(100vw - 32px)' }"
    >
      <n-form :model="joinForm" label-placement="top" @submit.prevent="joinClass">
        <n-form-item label="邀请码">
          <n-input
            v-model:value="joinForm.invitationCode"
            placeholder="请输入班级邀请码"
            clearable
            maxlength="20"
            @keyup.enter="joinClass"
          />
        </n-form-item>
      </n-form>
      <template #footer>
        <div class="modal-footer">
          <n-button :disabled="joining" @click="showJoinDialog = false">取消</n-button>
          <n-button
            type="primary"
            :loading="joining"
            :disabled="!normalizeText(joinForm.invitationCode)"
            @click="joinClass"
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
 * 班级列表视图。
 *
 * :Project: adaptive-edu
 * :File: ClassesView.vue
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import { onMounted, reactive, ref } from 'vue'
import { useRouter } from 'vue-router'
import {
  Add24Regular as Plus,
  Person24Filled as UserFilled,
  Person24Regular as User
} from '@vicons/fluent'

import { getClassList, joinClass as apiJoinClass, leaveClass as apiLeaveClass } from '@/api/student/class'
import { useCourseStore } from '@/stores/course'
import { useUserStore } from '@/stores/user'
import { appDialog, appMessage } from '@/utils/feedback'
import { asRecord, extractList, normalizeNumber, normalizeText, type Identifier } from './studentViewUtils'

interface StudentClassCard {
  id: Identifier
  name: string
  courseName: string
  studentCount: number
  teacherName: string
}

const router = useRouter()
const courseStore = useCourseStore()
const userStore = useUserStore()
const loading = ref(false)
const joining = ref(false)
const classes = ref<StudentClassCard[]>([])
const showJoinDialog = ref(false)
const joinForm = reactive({ invitationCode: '' })

/**
 * 收敛班级列表项。
 *
 * :param value: 班级原始数据。
 * :param index: 回退下标。
 * :returns: 班级卡片模型。
 */
function normalizeClassSummary(value: unknown, index: number): StudentClassCard {
  const classItem = asRecord(value)
  const publishedCourseNames = extractList(classItem.courses, [])
    .map(courseItem => {
      const course = asRecord(courseItem)
      return normalizeText(course.course_name ?? course.name)
    })
    .filter(Boolean)
  return {
    id: normalizeText(classItem.class_id ?? classItem.id) || index,
    name: normalizeText(classItem.class_name ?? classItem.name) || '未命名班级',
    courseName: normalizeText(classItem.course_name) || publishedCourseNames.join('、') || '未关联课程',
    studentCount: normalizeNumber(classItem.student_count),
    teacherName: normalizeText(classItem.teacher_username ?? classItem.teacher_name ?? classItem.teacher) || '未分配'
  }
}

/**
 * 收敛班级列表。
 *
 * :param value: 班级列表响应。
 * :returns: 班级卡片列表。
 */
function normalizeClassList(value: unknown): StudentClassCard[] {
  return extractList(value, ['classes']).map((classItem, index) => normalizeClassSummary(classItem, index))
}

/**
 * 加载班级列表。
 *
 * :returns: 无返回值。
 */
async function loadClasses(): Promise<void> {
  loading.value = true
  try {
    classes.value = normalizeClassList(await getClassList())
  } catch (error) {
    console.error('获取班级列表失败:', error)
    appMessage.error('获取班级列表失败')
  } finally {
    loading.value = false
  }
}

/**
 * 刷新学习上下文。
 *
 * :returns: 无返回值。
 */
async function refreshLearningContext(): Promise<void> {
  courseStore.invalidateCoursesCache()
  await Promise.allSettled([
    userStore.fetchUserInfo(),
    courseStore.fetchCourses()
  ])
}

/**
 * 查看班级。
 *
 * :param cls: 班级卡片。
 * :returns: 无返回值。
 */
function viewClass(cls: StudentClassCard): void {
  void router.push(`/student/classes/${cls.id}`)
}

/**
 * 加入班级。
 *
 * :returns: 无返回值。
 */
async function joinClass(): Promise<void> {
  const invitationCode = normalizeText(joinForm.invitationCode)
  if (!invitationCode) {
    appMessage.warning('请输入邀请码')
    return
  }

  joining.value = true
  try {
    const joinedClass = asRecord(await apiJoinClass({ code: invitationCode }))
    const joinedClassName = normalizeText(joinedClass.class_name ?? joinedClass.name)
    appMessage.success(joinedClassName ? `已加入${joinedClassName}` : '加入班级成功！')
    showJoinDialog.value = false
    joinForm.invitationCode = ''
    await Promise.all([loadClasses(), refreshLearningContext()])
  } catch (error) {
    console.error('加入班级失败:', error)
    const payload = asRecord(error)
    if (!payload.handledByInterceptor) {
      appMessage.error(normalizeText(payload.message) || '加入失败，请检查邀请码是否正确')
    }
  } finally {
    joining.value = false
  }
}

/**
 * 退出班级。
 *
 * :param cls: 班级卡片。
 * :returns: 无返回值。
 */
async function leaveClass(cls: StudentClassCard): Promise<void> {
  try {
    await appDialog.confirm(
      `确定要退出班级"${cls.name}"吗？`,
      '退出确认',
      { type: 'warning' }
    )

    await apiLeaveClass(cls.id)
    classes.value = classes.value.filter(classItem => classItem.id !== cls.id)
    if (String(courseStore.classId || '') === String(cls.id)) {
      courseStore.clearSelection()
    }
    await refreshLearningContext()
    appMessage.success('已退出班级')
  } catch (error) {
    if (error !== 'cancel') {
      console.error('退出班级失败:', error)
      appMessage.error('退出失败，请稍后重试')
    }
  }
}

onMounted(() => {
  void loadClasses()
})
</script>

<style scoped>
.classes-view {
  padding: 0;
}

.header-content {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
}

.page-header h2 {
  margin: 0 0 8px;
  font-size: 24px;
}

.page-header p {
  margin: 0;
  opacity: 0.9;
}

.classes-list {
  margin-top: 20px;
}

.classes-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 20px;
}

.class-card {
  transition: all 0.3s;
}

.class-card:hover {
  transform: translateY(-4px);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.12);
}

.class-header {
  display: flex;
  align-items: center;
  gap: 16px;
  margin-bottom: 16px;
}

.class-avatar {
  width: 48px;
  height: 48px;
  background: var(--primary-color);
  border-radius: 12px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  font-size: 20px;
  font-weight: 600;
}

.class-info h3 {
  margin: 0 0 4px;
  font-size: 16px;
  color: var(--text-primary);
}

.class-info p {
  margin: 0;
  font-size: 14px;
  color: var(--text-secondary);
}

.class-meta {
  display: flex;
  justify-content: space-between;
  gap: 20px;
  font-size: 13px;
  color: var(--text-secondary);
  margin-bottom: 16px;
}

.class-meta span {
  display: flex;
  align-items: center;
  gap: 4px;
}

.class-actions {
  display: flex;
  justify-content: space-between;
  padding-top: 12px;
  border-top: 1px solid var(--border-light);
}

.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: 12px;
}

@media (max-width: 1080px) {
  .classes-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 720px) {
  .header-content {
    flex-direction: column;
    align-items: flex-start;
  }

  .classes-grid {
    grid-template-columns: 1fr;
  }

  .class-meta {
    flex-direction: column;
    gap: 8px;
  }
}
</style>
