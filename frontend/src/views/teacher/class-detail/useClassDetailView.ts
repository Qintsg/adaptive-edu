/**
 * 班级详情页状态与行为。
 *
 * :Project: adaptive-edu
 * :File: useClassDetailView.ts
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import { onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import {
  createAnnouncement,
  deleteAnnouncement,
  deleteInvitation,
  generateInvitation,
  getAnnouncements,
  getClassDetail,
  getStudentProfiles,
  getInvitations,
  updateAnnouncement
} from '@/api/teacher/class'
import { appDialog, appMessage } from '@/utils/feedback'
import { downloadFile } from '@/utils/csv'
import { normalizeIdentifier, normalizeText, type Identifier } from '../teacherViewUtils'
import {
  buildStudentProfilesCsv,
  normalizeAnnouncementResponse,
  normalizeClassDetail,
  normalizeInvitationResponse,
  normalizeStudentResponse,
  type AnnouncementForm,
  type AnnouncementRow,
  type ClassInfo,
  type ClassStats,
  type CourseOption,
  type InvitationRow,
  type InviteForm,
  type StudentRow
} from './classDetailModels'

/**
 * 创建班级详情页状态。
 *
 * :returns: 班级详情页模板所需状态与行为。
 */
export function useClassDetailView() {
  const router = useRouter()
  const route = useRoute()
  const routeClassId = normalizeIdentifier(route.params.classId)
  const loading = ref(false)
  const classInfo = reactive<ClassInfo>({ id: routeClassId, name: '', courses: [] })
  const students = ref<StudentRow[]>([])
  const courseOptions = ref<CourseOption[]>([])
  const selectedCourseId = ref<Identifier | null>(normalizeIdentifier(route.query.course_id ?? route.query.courseId))
  const currentCourseName = ref('')
  const stats = reactive<ClassStats>({ totalStudents: 0, avgProgress: 0, weeklyActive: 0 })
  const currentInviteCode = ref('')
  const invitations = ref<InvitationRow[]>([])
  const invitationsLoading = ref(false)
  const inviteDialogVisible = ref(false)
  const inviteSubmitting = ref(false)
  const inviteForm = reactive<InviteForm>({ maxUses: 100, expiresDays: 30 })
  const announcements = ref<AnnouncementRow[]>([])
  const announcementsLoading = ref(false)
  const announcementDialogVisible = ref(false)
  const announcementSubmitting = ref(false)
  const editingAnnouncement = ref<AnnouncementRow | null>(null)
  const announcementForm = reactive<AnnouncementForm>({ title: '', content: '' })

  /**
   * 加载班级详情与学生列表。
   *
   * :returns: 无返回值。
   */
  async function loadClassDetail(): Promise<void> {
    if (!classInfo.id) return
    loading.value = true
    try {
      const [detailRes, studentsRes] = await Promise.allSettled([
        getClassDetail(classInfo.id),
        getStudentProfiles(classInfo.id, selectedCourseId.value ? { course_id: selectedCourseId.value } : {})
      ])
      if (detailRes.status === 'fulfilled') {
        Object.assign(classInfo, normalizeClassDetail(detailRes.value, classInfo.id))
        courseOptions.value = classInfo.courses
      }
      if (studentsRes.status === 'fulfilled') {
        const studentData = normalizeStudentResponse(studentsRes.value)
        students.value = studentData.students
        if (studentData.courseOptions.length) courseOptions.value = studentData.courseOptions
        if (!selectedCourseId.value && studentData.currentCourseId) selectedCourseId.value = studentData.currentCourseId
        currentCourseName.value = studentData.currentCourseName
        stats.totalStudents = studentData.students.length
        stats.avgProgress = studentData.classAverageMasteryPercent
        stats.weeklyActive = studentData.weeklyActive
      }
    } catch (error) {
      console.error('加载班级详情失败:', error)
      appMessage.error('加载班级详情失败')
    } finally {
      loading.value = false
    }
  }

  /**
   * 重新加载当前课程上下文下的学生画像摘要。
   *
   * :returns: 无返回值。
   */
  async function loadStudentProfiles(): Promise<void> {
    if (!classInfo.id) return
    loading.value = true
    try {
      const studentData = normalizeStudentResponse(await getStudentProfiles(
        classInfo.id,
        selectedCourseId.value ? { course_id: selectedCourseId.value } : {}
      ))
      students.value = studentData.students
      if (studentData.courseOptions.length) courseOptions.value = studentData.courseOptions
      if (studentData.currentCourseId) selectedCourseId.value = studentData.currentCourseId
      currentCourseName.value = studentData.currentCourseName
      stats.totalStudents = studentData.students.length
      stats.avgProgress = studentData.classAverageMasteryPercent
      stats.weeklyActive = studentData.weeklyActive
    } catch (error) {
      console.error('加载学生画像摘要失败:', error)
      appMessage.error('加载学生画像摘要失败')
    } finally {
      loading.value = false
    }
  }

  /**
   * 切换班级画像课程上下文。
   *
   * :param courseId: 课程 ID。
   * :returns: 无返回值。
   */
  function handleCourseChange(courseId: Identifier | null): void {
    selectedCourseId.value = courseId
    const nextQuery = { ...route.query }
    delete nextQuery.course_id
    delete nextQuery.courseId
    if (courseId) nextQuery.course_id = String(courseId)
    void router.replace({
      query: nextQuery
    })
    void loadStudentProfiles()
  }

  /**
   * 下载学生画像横向概览 CSV。
   *
   * :returns: 无返回值。
   */
  function exportStudentProfilesCsv(): void {
    if (!students.value.length) {
      appMessage.warning('暂无学生画像可导出')
      return
    }
    const csv = buildStudentProfilesCsv(students.value, classInfo.name, currentCourseName.value)
    downloadFile(csv, `${classInfo.name || '班级'}-${currentCourseName.value || '课程'}-学生画像概览.csv`)
  }

  /**
   * 打开教师视角学生画像详情。
   *
   * :param student: 学生行。
   * :returns: 无返回值。
   */
  function openStudentProfile(student: StudentRow): void {
    void router.push({
      path: `/teacher/students/${student.id}/profile`,
      query: {
        ...(classInfo.id ? { classId: String(classInfo.id) } : {}),
        ...(selectedCourseId.value ? { course_id: String(selectedCourseId.value) } : {}),
        ...(currentCourseName.value ? { course_name: currentCourseName.value } : {})
      }
    })
  }

  /**
   * 打开邀请码弹窗。
   *
   * :returns: 无返回值。
   */
  function showInviteDialog(): void {
    inviteForm.maxUses = 100
    inviteForm.expiresDays = 30
    inviteDialogVisible.value = true
  }

  /**
   * 加载邀请码列表。
   *
   * :returns: 无返回值。
   */
  async function loadInvitations(): Promise<void> {
    invitationsLoading.value = true
    try {
      invitations.value = normalizeInvitationResponse(await getInvitations(classInfo.id))
    } catch (error) {
      console.error('加载邀请码失败:', error)
    } finally {
      invitationsLoading.value = false
    }
  }

  /**
   * 生成邀请码。
   *
   * :returns: 无返回值。
   */
  async function handleGenerateInvitation(): Promise<void> {
    if (!classInfo.id) return
    const maxUses = Number(inviteForm.maxUses)
    const expiresDays = Number(inviteForm.expiresDays)
    if (!Number.isFinite(maxUses) || maxUses < 0 || !Number.isFinite(expiresDays) || expiresDays < 1) {
      appMessage.warning('请填写有效的邀请码配置')
      return
    }

    inviteSubmitting.value = true
    try {
      const response = await generateInvitation({
        class_id: classInfo.id,
        max_uses: Math.floor(maxUses),
        expires_days: Math.floor(expiresDays)
      })
      currentInviteCode.value = normalizeText(response.code ?? response.invite_code)
      inviteDialogVisible.value = false
      await loadInvitations()
      appMessage.success('邀请码已生成')
    } catch (error) {
      console.error('生成邀请码失败:', error)
      appMessage.error('生成邀请码失败')
    } finally {
      inviteSubmitting.value = false
    }
  }

  /**
   * 复制邀请码。
   *
   * :param code: 邀请码。
   * :returns: 无返回值。
   */
  function copyInviteCode(code: string): void {
    const invitationCode = normalizeText(code)
    if (!invitationCode) return
    void navigator.clipboard.writeText(invitationCode)
      .then(() => appMessage.success('邀请码已复制到剪贴板'))
      .catch(() => appMessage.info(`请手动复制：${invitationCode}`))
  }

  /**
   * 复制邀请说明。
   *
   * :param code: 邀请码。
   * :returns: 无返回值。
   */
  function copyInviteText(code: string): void {
    const invitationCode = normalizeText(code)
    if (!invitationCode) return
    const inviteText = `请登录学生端，在“课程选择”或“我的班级”页面点击“加入班级”，输入班级「${classInfo.name || '当前班级'}」的邀请码：${invitationCode}`
    void navigator.clipboard.writeText(inviteText)
      .then(() => appMessage.success('邀请说明已复制'))
      .catch(() => appMessage.info(`请手动发送邀请码：${invitationCode}`))
  }

  /**
   * 删除邀请码。
   *
   * :param invitation: 邀请码行。
   * :returns: 无返回值。
   */
  async function handleDeleteInvitation(invitation: InvitationRow): Promise<void> {
    try {
      await appDialog.confirm(`确定删除邀请码 ${invitation.code} 吗？`, '删除邀请码', { type: 'warning' })
      await deleteInvitation(invitation.id)
      if (currentInviteCode.value === invitation.code) currentInviteCode.value = ''
      appMessage.success('邀请码已删除')
      await loadInvitations()
    } catch (error) {
      if (error !== 'cancel') appMessage.error('删除邀请码失败')
    }
  }

  /**
   * 加载公告列表。
   *
   * :returns: 无返回值。
   */
  async function loadAnnouncements(): Promise<void> {
    announcementsLoading.value = true
    try {
      announcements.value = normalizeAnnouncementResponse(await getAnnouncements(classInfo.id))
    } catch (error) {
      console.error('加载公告失败:', error)
    } finally {
      announcementsLoading.value = false
    }
  }

  /**
   * 打开公告弹窗。
   *
   * :param item: 公告行。
   * :returns: 无返回值。
   */
  function showAnnouncementDialog(item: AnnouncementRow | null = null): void {
    editingAnnouncement.value = item
    announcementForm.title = item?.title || ''
    announcementForm.content = item?.content || ''
    announcementDialogVisible.value = true
  }

  /**
   * 提交公告。
   *
   * :returns: 无返回值。
   */
  async function submitAnnouncement(): Promise<void> {
    if (!classInfo.id) return
    const title = normalizeText(announcementForm.title)
    const content = normalizeText(announcementForm.content)
    if (!title || !content) {
      appMessage.warning('请输入公告标题和内容')
      return
    }

    announcementSubmitting.value = true
    try {
      if (editingAnnouncement.value) {
        await updateAnnouncement(editingAnnouncement.value.id, { title, content })
        appMessage.success('公告已更新')
      } else {
        await createAnnouncement(classInfo.id, { title, content })
        appMessage.success('公告已发布')
      }
      announcementDialogVisible.value = false
      await loadAnnouncements()
    } catch (error) {
      console.error('提交公告失败:', error)
      appMessage.error('操作失败')
    } finally {
      announcementSubmitting.value = false
    }
  }

  /**
   * 删除公告。
   *
   * :param id: 公告 ID。
   * :returns: 无返回值。
   */
  async function handleDeleteAnnouncement(id: Identifier): Promise<void> {
    try {
      await appDialog.confirm('确定删除该公告？', '提示', { type: 'warning' })
      await deleteAnnouncement(id)
      appMessage.success('公告已删除')
      await loadAnnouncements()
    } catch (error) {
      if (error !== 'cancel') appMessage.error('删除失败')
    }
  }

  /**
   * 返回班级列表。
   *
   * :returns: 无返回值。
   */
  function goBack(): void {
    void router.push('/teacher/classes')
  }

  onMounted(() => {
    void loadClassDetail()
    void loadInvitations()
    void loadAnnouncements()
  })

  return {
    announcementDialogVisible,
    announcementForm,
    announcementSubmitting,
    announcements,
    announcementsLoading,
    classInfo,
    courseOptions,
    copyInviteCode,
    copyInviteText,
    currentInviteCode,
    currentCourseName,
    editingAnnouncement,
    exportStudentProfilesCsv,
    goBack,
    handleCourseChange,
    handleDeleteAnnouncement,
    handleDeleteInvitation,
    handleGenerateInvitation,
    invitations,
    invitationsLoading,
    inviteDialogVisible,
    inviteForm,
    inviteSubmitting,
    loading,
    showAnnouncementDialog,
    showInviteDialog,
    openStudentProfile,
    selectedCourseId,
    stats,
    students,
    submitAnnouncement
  }
}
