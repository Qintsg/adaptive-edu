/**
 * Agent 资源证据抽屉单元测试。
 *
 * :Project: adaptive-edu
 * :File: EvidenceDrawer.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-14
 */
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'

import EvidenceDrawer from '../EvidenceDrawer.vue'
import type { GeneratedLearningResource } from '@/api/student/agent'

const DrawerStub = {
  props: {
    show: Boolean
  },
  emits: ['update:show'],
  template: '<div><slot /></div>'
}

const DrawerContentStub = {
  props: {
    title: String
  },
  template: '<section><h2>{{ title }}</h2><slot /></section>'
}

const ButtonStub = {
  props: {
    disabled: Boolean
  },
  emits: ['click'],
  template: '<button :disabled="disabled" @click="$emit(\'click\')"><slot /></button>'
}

const SimpleSlotStub = {
  template: '<div><slot /><slot name="extra" /></div>'
}

function buildResource(evidence: Array<Record<string, unknown>>): GeneratedLearningResource {
  return {
    resource_id: 1,
    resource_type: 'explanation',
    title: 'MapReduce 讲解',
    content: '内容',
    content_payload: {},
    evidence,
    profile_snapshot: {},
    metadata: {},
    knowledge_point_id: 5,
    knowledge_point_name: 'MapReduce',
    status: 'completed',
    created_at: null
  }
}

function mountDrawer(resource: GeneratedLearningResource) {
  return mount(EvidenceDrawer, {
    props: {
      show: true,
      resource,
      warnings: []
    },
    global: {
      stubs: {
        'n-alert': SimpleSlotStub,
        'n-button': ButtonStub,
        'n-drawer': DrawerStub,
        'n-drawer-content': DrawerContentStub,
        'n-empty': SimpleSlotStub,
        'n-tag': SimpleSlotStub
      }
    }
  })
}

describe('components/agent/EvidenceDrawer', () => {
  it('emits knowledge map jump for knowledge point evidence', async () => {
    const wrapper = mountDrawer(buildResource([
      {
        source_type: 'knowledge_point',
        id: 9,
        title: 'Shuffle',
        summary: 'MapReduce 的分发阶段'
      }
    ]))

    const jumpButton = wrapper.findAll('button').find(button => button.text().includes('去知识图谱'))
    await jumpButton?.trigger('click')

    expect(wrapper.emitted('jumpKnowledge')).toEqual([[9, 'Shuffle']])
    expect(wrapper.emitted('update:show')).toEqual([[false]])
  })

  it('emits resource list jump for course resource evidence', async () => {
    const wrapper = mountDrawer(buildResource([
      {
        source_type: 'course_resource',
        id: 13,
        title: 'Spark SQL 讲义',
        summary: '课程资料',
        resource_type: 'document'
      }
    ]))

    const jumpButton = wrapper.findAll('button').find(button => button.text().includes('查看资源库'))
    await jumpButton?.trigger('click')

    expect(wrapper.emitted('jumpResource')).toEqual([[13, 'Spark SQL 讲义']])
    expect(wrapper.emitted('update:show')).toEqual([[false]])
  })

  it('disables knowledge evidence jump when point id is missing', () => {
    const wrapper = mountDrawer(buildResource([
      {
        source_type: 'knowledge_point',
        title: '只有名称',
        summary: '缺少知识点 ID'
      }
    ]))

    const jumpButton = wrapper.findAll('button').find(button => button.text().includes('去知识图谱'))

    expect(jumpButton?.attributes('disabled')).toBeDefined()
    expect(wrapper.emitted('jumpKnowledge')).toBeUndefined()
  })
})
