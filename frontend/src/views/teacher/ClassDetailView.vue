<template>
  <div class="class-detail-view">
    <n-page-header @back="goBack">
      <template #title>{{ classInfo.name }}</template>
    </n-page-header>

    <n-grid :cols="24" :x-gap="20" :y-gap="20" responsive="screen" class="content-row">
      <n-grid-item :span="24" :lg="16">
        <ClassStudentsTable
          :students="students"
          :loading="loading"
          :course-options="courseOptions"
          :selected-course-id="selectedCourseId"
          :current-course-name="currentCourseName"
          @invite="showInviteDialog"
          @export="exportStudentProfilesCsv"
          @course-change="handleCourseChange"
          @open-profile="openStudentProfile"
        />
      </n-grid-item>
      <n-grid-item :span="24" :lg="8">
        <ClassStatsCard :stats="stats" />
        <ClassInviteCard
          :current-invite-code="currentInviteCode"
          :invitations="invitations"
          :loading="invitationsLoading"
          @create="showInviteDialog"
          @copy-code="copyInviteCode"
          @copy-text="copyInviteText"
          @delete="handleDeleteInvitation"
        />
        <ClassAnnouncementsCard
          :announcements="announcements"
          :loading="announcementsLoading"
          @create="showAnnouncementDialog()"
          @edit="showAnnouncementDialog"
          @delete="handleDeleteAnnouncement"
        />
      </n-grid-item>
    </n-grid>

    <AnnouncementModal
      v-model:show="announcementDialogVisible"
      :editing="Boolean(editingAnnouncement)"
      :submitting="announcementSubmitting"
      :form="announcementForm"
      @update:title="announcementForm.title = $event"
      @update:content="announcementForm.content = $event"
      @submit="submitAnnouncement"
    />
    <InviteModal
      v-model:show="inviteDialogVisible"
      :submitting="inviteSubmitting"
      :form="inviteForm"
      @update:expires-days="inviteForm.expiresDays = $event"
      @update:max-uses="inviteForm.maxUses = $event"
      @submit="handleGenerateInvitation"
    />
  </div>
</template>

<script setup lang="ts">
/**
 * 教师端班级详情视图。
 *
 * :Project: adaptive-edu
 * :File: ClassDetailView.vue
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import ClassAnnouncementsCard from './class-detail/ClassAnnouncementsCard.vue'
import ClassInviteCard from './class-detail/ClassInviteCard.vue'
import ClassStatsCard from './class-detail/ClassStatsCard.vue'
import ClassStudentsTable from './class-detail/ClassStudentsTable.vue'
import AnnouncementModal from './class-detail/AnnouncementModal.vue'
import InviteModal from './class-detail/InviteModal.vue'
import { useClassDetailView } from './class-detail/useClassDetailView'

const {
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
  openStudentProfile,
  selectedCourseId,
  showAnnouncementDialog,
  showInviteDialog,
  stats,
  students,
  submitAnnouncement
} = useClassDetailView()
</script>

<style scoped>
.content-row {
  margin-top: 20px;
}
</style>
