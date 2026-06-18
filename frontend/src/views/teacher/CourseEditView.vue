<template>
  <div class="course-edit-view">
    <n-page-header @back="goBack">
      <template #title>{{ isEdit ? '编辑课程' : '创建课程' }}</template>
    </n-page-header>

    <div class="course-edit-grid">
      <n-card class="form-card" shadow="hover">
        <template #header>
          <div class="card-title">基础信息</div>
        </template>
        <n-spin :show="loading">
          <n-form ref="courseFormRef" :model="form" :rules="courseRules" label-placement="top">
            <n-form-item label="课程名称" path="name">
              <n-input v-model:value="form.name" placeholder="请输入课程名称" />
            </n-form-item>
            <n-form-item label="课程描述">
              <n-input v-model:value="form.description" type="textarea" :rows="5" placeholder="请输入课程描述" />
            </n-form-item>
            <n-form-item v-if="!isEdit" label="发布到班级">
              <n-switch v-model:value="form.publishToClass" />
            </n-form-item>
            <n-form-item v-if="!isEdit && form.publishToClass" label="目标班级" path="publishClassId">
              <n-select
                v-model:value="form.publishClassId"
                placeholder="请选择班级"
                :loading="classLoading"
                :options="classSelectOptions"
                filterable
              />
            </n-form-item>
            <n-form-item v-if="!isEdit" label="资源压缩包">
              <n-upload
                directory-dnd
                :default-upload="false"
                :max="1"
                accept=".zip"
                :file-list="archiveFileList"
                @update:file-list="handleArchiveChange"
              >
                <n-upload-dragger>
                  <div class="upload-icon">
                    <AppIcon name="Upload" :size="34" />
                  </div>
                  <n-text>拖拽 ZIP 压缩包到此处，或点击上传</n-text>
                  <n-p depth="3">支持直接导入课程图谱、题库、PPT、视频、教材与作业库压缩包</n-p>
                </n-upload-dragger>
              </n-upload>
            </n-form-item>
            <n-form-item>
              <n-space>
                <n-button type="primary" :loading="saving" @click="saveCourse">{{ isEdit ? '保存修改' : '创建课程' }}</n-button>
                <n-button v-if="isEdit" type="success" secondary @click="goToResourceImport">前往资源导入</n-button>
                <n-button @click="goBack">取消</n-button>
              </n-space>
            </n-form-item>
          </n-form>
        </n-spin>
      </n-card>

      <n-card class="guide-card" shadow="hover">
        <template #header>
          <div class="card-title">导入说明</div>
        </template>
        <div class="guide-content">
          <p>创建课程时可直接上传 ZIP 压缩包，系统会自动导入以下内容：</p>
          <ul>
            <li>知识图谱 Excel / JSON</li>
            <li>初始评测与作业题库</li>
            <li>PPT、视频、电子教材</li>
            <li>课程资源 JSON 与作业库</li>
          </ul>
          <p>如果暂时没有压缩包，也可以先创建课程，随后进入课程工作台继续维护题库、资源和知识图谱。</p>
        </div>
      </n-card>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * 教师端课程编辑视图。
 *
 * :Project: adaptive-edu
 * :File: CourseEditView.vue
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { FormInst, FormRules, SelectOption, UploadFileInfo } from 'naive-ui'

import AppIcon from '@/components/common/AppIcon.vue'
import { appMessage } from '@/utils/feedback'
import {
  createCourse,
  getCourseDetail,
  updateCourse,
  type TeacherCreatedCoursePayload
} from '@/api/teacher/course'
import {
  getMyClasses,
  type TeacherClassPayload
} from '@/api/teacher/class'
import { useCourseStore } from '@/stores/course'
import { extractList, normalizeIdentifier, normalizeText, type Identifier } from './teacherViewUtils'

interface ClassOptionRow {
  id: Identifier
  name: string
}

interface CourseForm {
  name: string
  description: string
  publishToClass: boolean
  publishClassId: Identifier | null
}

const router = useRouter()
const route = useRoute()
const courseStore = useCourseStore()
const currentCourseId = computed(() => normalizeIdentifier(route.params.courseId))
const loading = ref(false)
const saving = ref(false)
const classLoading = ref(false)
const isEdit = computed(() => Boolean(currentCourseId.value))
const classOptions = ref<ClassOptionRow[]>([])
const courseFormRef = ref<FormInst | null>(null)
const form = reactive<CourseForm>({
  name: '',
  description: '',
  publishToClass: false,
  publishClassId: null
})
const archiveFile = ref<File | null>(null)
const archiveFileList = ref<UploadFileInfo[]>([])

const courseRules: FormRules = {
  name: { required: true, message: '请输入课程名称', trigger: ['input', 'blur'] }
}

const classSelectOptions = computed<SelectOption[]>(() => classOptions.value.map(classItem => ({
  label: classItem.name,
  value: classItem.id
})))

/**
 * 收敛班级选项。
 *
 * :param value: 后端班级 payload。
 * :param index: 回退序号。
 * :returns: 班级选项。
 */
function normalizeClassOption(value: TeacherClassPayload, index: number): ClassOptionRow {
  return {
    id: normalizeIdentifier(value.class_id ?? value.id, index) ?? index,
    name: normalizeText(value.name ?? value.class_name) || '未命名班级'
  }
}

/**
 * 收敛已创建课程。
 *
 * :param value: 创建接口响应。
 * :returns: 课程摘要。
 */
function normalizeCreatedCourse(value: TeacherCreatedCoursePayload): { courseId: Identifier | null; courseName: string } {
  return {
    courseId: normalizeIdentifier(value.course_id ?? value.id),
    courseName: normalizeText(value.course_name ?? value.name)
  }
}

/**
 * 加载课程详情。
 *
 * :returns: 无返回值。
 */
async function loadCourseDetail(): Promise<void> {
  if (!isEdit.value || !currentCourseId.value) return

  loading.value = true
  try {
    const detail = await getCourseDetail(currentCourseId.value)
    form.name = normalizeText(detail.course_name ?? detail.name)
    form.description = normalizeText(detail.course_description ?? detail.description)
  } catch (error) {
    console.error('加载课程详情失败:', error)
    appMessage.error('加载课程详情失败')
  } finally {
    loading.value = false
  }
}

/**
 * 返回课程列表。
 *
 * :returns: 无返回值。
 */
function goBack(): void {
  void router.push('/teacher/courses')
}

/**
 * 前往资源导入。
 *
 * :returns: 无返回值。
 */
function goToResourceImport(): void {
  void router.push(`/teacher/courses/${currentCourseId.value}/workspace/resources`)
}

/**
 * 处理压缩包文件列表变化。
 *
 * :param files: Naive 上传文件列表。
 * :returns: 无返回值。
 */
function handleArchiveChange(files: UploadFileInfo[]): void {
  archiveFileList.value = files.slice(-1)
  archiveFile.value = archiveFileList.value[0]?.file ?? null
}

/**
 * 加载班级选项。
 *
 * :returns: 无返回值。
 */
async function loadClassOptions(): Promise<void> {
  if (isEdit.value) return

  classLoading.value = true
  try {
    const response = await getMyClasses({ page: 1, page_size: 100, size: 100 })
    classOptions.value = extractList(response, ['classes', 'results'])
      .map((item, index) => normalizeClassOption(item as TeacherClassPayload, index))
    if (classOptions.value.length === 1) {
      form.publishToClass = true
      form.publishClassId = classOptions.value[0].id
    }
  } catch (error) {
    console.error('加载班级列表失败:', error)
  } finally {
    classLoading.value = false
  }
}

/**
 * 保存课程。
 *
 * :returns: 无返回值。
 */
async function saveCourse(): Promise<void> {
  await courseFormRef.value?.validate()
  const courseName = normalizeText(form.name)
  if (!courseName) return

  if (!isEdit.value && form.publishToClass && !form.publishClassId) {
    appMessage.warning('请选择要发布到的班级')
    return
  }

  saving.value = true
  try {
    if (isEdit.value && currentCourseId.value) {
      await updateCourse(currentCourseId.value, {
        course_name: courseName,
        course_description: normalizeText(form.description)
      })
      appMessage.success('课程更新成功')
      await router.push(`/teacher/courses/${currentCourseId.value}`)
      return
    }

    const createdCourse = normalizeCreatedCourse(await createCourse({
      course_name: courseName,
      course_description: normalizeText(form.description),
      archive: archiveFile.value,
      publish_class_id: form.publishToClass ? form.publishClassId : null
    }))
    if (createdCourse.courseId) {
      courseStore.addCourse({
        course_id: createdCourse.courseId,
        course_name: createdCourse.courseName || courseName,
        name: createdCourse.courseName || courseName
      })
      courseStore.setCurrentCourse({
        course_id: createdCourse.courseId,
        course_name: createdCourse.courseName || courseName,
        name: createdCourse.courseName || courseName
      })
      appMessage.success('课程创建成功')
      await router.push(`/teacher/courses/${createdCourse.courseId}`)
      return
    }

    appMessage.success('课程创建成功')
    await router.push('/teacher/courses')
  } catch (error) {
    console.error('保存课程失败:', error)
    appMessage.error('保存失败，请重试')
  } finally {
    saving.value = false
  }
}

onMounted(() => {
  void loadCourseDetail()
  void loadClassOptions()
})
</script>

<style scoped>
.course-edit-view {
  padding: 0;
}

.course-edit-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.3fr) minmax(320px, 0.7fr);
  gap: 20px;
  margin-top: 20px;
}

.card-title {
  font-weight: 600;
}

.upload-icon {
  margin-bottom: 8px;
  color: var(--fl-color-brand-foreground);
}

.guide-content {
  color: var(--fl-color-neutral-foreground-2);
  line-height: 1.8;
}

.guide-content ul {
  margin: 12px 0;
  padding-left: 18px;
}

@media (max-width: 960px) {
  .course-edit-grid {
    grid-template-columns: 1fr;
  }
}
</style>
