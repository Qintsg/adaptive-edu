<template>
  <n-card shadow="hover" class="invite-card">
    <template #header>
      <div class="card-header">
        <span>邀请学生</span>
        <n-button type="primary" text size="small" @click="$emit('create')">生成邀请码</n-button>
      </div>
    </template>

    <div v-if="currentInviteCode" class="invite-current">
      <span class="invite-label">最新邀请码</span>
      <div class="invite-code">{{ currentInviteCode }}</div>
      <div class="invite-actions">
        <n-button size="small" @click="$emit('copy-code', currentInviteCode)">复制邀请码</n-button>
        <n-button size="small" @click="$emit('copy-text', currentInviteCode)">复制邀请说明</n-button>
      </div>
    </div>
    <n-alert v-else title="生成邀请码后，学生可在课程选择页或我的班级页输入邀请码加入。" type="info" show-icon :closable="false" />

    <n-divider content-position="left">邀请码记录</n-divider>

    <n-spin :show="loading">
      <div class="invite-list">
        <n-empty v-if="!invitations.length" description="暂无邀请码" :image-size="64" />
        <div v-else v-for="invitation in invitations" :key="invitation.id" class="invite-item">
          <div class="invite-item-main">
            <div class="invite-item-code">{{ invitation.code }}</div>
            <div class="invite-item-meta">
              <n-tag size="small" :type="invitation.isValid ? 'success' : 'info'">
                {{ invitation.isValid ? '可用' : '不可用' }}
              </n-tag>
              <span>{{ invitation.usageText }}</span>
              <span>到期：{{ invitation.expiresAtText }}</span>
            </div>
          </div>
          <div class="invite-item-actions">
            <n-button type="primary" text size="small" @click="$emit('copy-text', invitation.code)">复制</n-button>
            <n-button type="error" text size="small" @click="$emit('delete', invitation)">删除</n-button>
          </div>
        </div>
      </div>
    </n-spin>
  </n-card>
</template>

<script setup lang="ts">
/**
 * 班级详情邀请码卡片。
 *
 * :Project: adaptive-edu
 * :File: ClassInviteCard.vue
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import type { InvitationRow } from './classDetailModels'

defineProps<{
  currentInviteCode: string
  invitations: InvitationRow[]
  loading: boolean
}>()

defineEmits<{
  create: []
  'copy-code': [code: string]
  'copy-text': [code: string]
  delete: [invitation: InvitationRow]
}>()
</script>

<style scoped>
.invite-card {
  margin-top: 16px;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.invite-current {
  text-align: center;
  padding: 12px 0 8px;
}

.invite-label {
  color: var(--fl-color-neutral-foreground-3);
  font-size: 13px;
}

.invite-code {
  margin: 8px 0 12px;
  color: var(--fl-color-brand-foreground);
  font-size: 30px;
  font-weight: 800;
  letter-spacing: 5px;
}

.invite-actions {
  display: flex;
  justify-content: center;
  gap: 8px;
  flex-wrap: wrap;
}

.invite-list {
  min-height: 72px;
}

.invite-item {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  padding: 12px 0;
  border-bottom: 1px solid var(--fl-color-stroke-1);
}

.invite-item:last-child {
  border-bottom: none;
}

.invite-item-code {
  color: var(--fl-color-neutral-foreground-1);
  font-size: 16px;
  font-weight: 700;
  letter-spacing: 2px;
}

.invite-item-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 6px;
  color: var(--fl-color-neutral-foreground-3);
  font-size: 12px;
}

.invite-item-actions {
  display: flex;
  flex-shrink: 0;
  gap: 4px;
}
</style>
