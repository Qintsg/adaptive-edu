<template>
  <n-card shadow="hover">
    <template #header>
      <div class="card-header">
        <div>
          <span>学生画像横向视图</span>
          <small>{{ currentCourseName || '按班级默认课程统计' }}</small>
        </div>
        <div class="header-actions">
          <n-select
            :value="selectedCourseId"
            :options="courseOptions"
            size="small"
            class="course-select"
            placeholder="选择课程上下文"
            @update:value="$emit('course-change', $event)"
          />
          <n-button size="small" secondary @click="$emit('export')">
            <template #icon>
              <AppIcon name="ArrowDownload" />
            </template>
            导出 CSV
          </n-button>
          <n-button type="primary" size="small" @click="$emit('invite')">邀请学生</n-button>
        </div>
      </div>
    </template>
    <n-data-table
      :columns="columns"
      :data="students"
      :loading="loading"
      :pagination="false"
      :row-key="rowKey"
      :scroll-x="1080"
    />
  </n-card>
</template>

<script setup lang="ts">
/**
 * 班级详情学生列表。
 *
 * :Project: adaptive-edu
 * :File: ClassStudentsTable.vue
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import { h } from 'vue'
import { NAvatar, NButton, NProgress, NTag, type DataTableColumns } from 'naive-ui'

import AppIcon from '@/components/common/AppIcon.vue'
import type { CourseOption, StudentRow } from './classDetailModels'

const emit = defineEmits<{
  invite: []
  export: []
  'course-change': [value: number | string | null]
  'open-profile': [student: StudentRow]
}>()

defineProps<{
  students: StudentRow[]
  loading: boolean
  courseOptions: CourseOption[]
  selectedCourseId: number | string | null
  currentCourseName: string
}>()

const columns: DataTableColumns<StudentRow> = [
  {
    title: '学生',
    key: 'name',
    minWidth: 220,
    render(row) {
      return h('div', { class: 'student-cell' }, [
        h(NAvatar, { size: 32, class: 'student-avatar' }, { default: () => (row.realName || row.name || '学').charAt(0) }),
        h('div', [
          h('div', { class: 'student-name' }, row.realName || row.name),
          h('div', { class: 'student-username' }, row.username)
        ])
      ])
    }
  },
  { title: '学号', key: 'studentId', width: 140 },
  {
    title: '风险',
    key: 'risk',
    width: 150,
    sorter: (left, right) => left.riskRank - right.riskRank,
    defaultSortOrder: 'descend',
    render(row) {
      const tagType = row.riskLevel === 'high' ? 'error' : row.riskLevel === 'medium' ? 'warning' : 'success'
      return h('div', { class: 'risk-cell' }, [
        h(NTag, { type: tagType, size: 'small', bordered: false }, { default: () => row.riskLabel }),
        row.riskReasons.length
          ? h('span', { class: 'risk-reason' }, row.riskReasons[0])
          : h('span', { class: 'risk-reason muted' }, '暂无风险')
      ])
    }
  },
  {
    title: '掌握均值',
    key: 'averageMasteryPercent',
    width: 190,
    sorter: (left, right) => left.averageMasteryPercent - right.averageMasteryPercent,
    render(row) {
      return h('div', { class: 'mastery-cell' }, [
        h('span', `${row.averageMasteryPercent}%`),
        h(NProgress, {
          percentage: row.averageMasteryPercent,
          height: 8,
          showIndicator: false,
          type: 'line',
          status: row.averageMasteryPercent < 60 ? 'warning' : 'success'
        })
      ])
    }
  },
  {
    title: '薄弱项',
    key: 'weakMasteryCount',
    width: 110,
    sorter: (left, right) => left.weakMasteryCount - right.weakMasteryCount,
    render(row) {
      return h(NTag, {
        type: row.weakMasteryCount ? 'warning' : 'success',
        size: 'small',
        bordered: false
      }, { default: () => `${row.weakMasteryCount} 个` })
    }
  },
  {
    title: '答题正确率',
    key: 'answerAccuracy',
    width: 130,
    sorter: (left, right) => left.answerAccuracy - right.answerAccuracy,
    render(row) {
      return row.answerTotal
        ? `${row.answerAccuracy}% / ${row.answerTotal} 题`
        : '暂无答题'
    }
  },
  {
    title: '最近活跃',
    key: 'lastActiveText',
    width: 130,
    sorter: (left, right) => new Date(left.lastActiveAt || 0).getTime() - new Date(right.lastActiveAt || 0).getTime()
  },
  { title: '加入时间', key: 'enrolledAt', width: 120 },
  {
    title: '操作',
    key: 'actions',
    width: 120,
    fixed: 'right',
    render(row) {
      return h(NButton, {
        size: 'small',
        text: true,
        type: 'primary',
        onClick: () => emit('open-profile', row)
      }, { default: () => '查看画像' })
    }
  }
]

/**
 * 表格行 key。
 *
 * :param row: 学生行。
 * :returns: 学生 ID。
 */
function rowKey(row: StudentRow): string | number {
  return row.id
}
</script>

<style scoped>
.card-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
}

.card-header small {
  display: block;
  margin-top: 4px;
  color: var(--fl-color-neutral-foreground-3);
  font-size: 12px;
}

.header-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  flex-wrap: wrap;
}

.course-select {
  width: 220px;
}

.student-cell {
  display: flex;
  align-items: center;
  gap: 10px;
}

.student-avatar {
  background: var(--fl-color-brand-background);
  color: #fff;
  font-size: 14px;
}

.student-name {
  font-weight: 600;
}

.student-username {
  font-size: 12px;
  color: var(--fl-color-neutral-foreground-3);
}

.risk-cell {
  display: grid;
  gap: 4px;
}

.risk-reason {
  max-width: 128px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--fl-color-neutral-foreground-3);
  font-size: 12px;
}

.risk-reason.muted {
  color: var(--fl-color-neutral-foreground-disabled);
}

.mastery-cell {
  display: grid;
  gap: 6px;
}

.mastery-cell span {
  color: var(--fl-color-neutral-foreground-2);
  font-size: 13px;
}

@media (max-width: 768px) {
  .card-header {
    align-items: stretch;
    flex-direction: column;
  }

  .header-actions {
    justify-content: stretch;
  }

  .course-select,
  .header-actions .n-button {
    flex: 1 1 160px;
  }
}
</style>
