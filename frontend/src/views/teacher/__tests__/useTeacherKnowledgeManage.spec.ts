/**
 * 教师端知识图谱管理状态机单元测试。
 *
 * :Project: adaptive-edu
 * :File: useTeacherKnowledgeManage.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-16
 */
import { createPinia, setActivePinia } from 'pinia'
import { defineComponent, nextTick } from 'vue'
import { mount } from '@vue/test-utils'

import { useCourseStore } from '@/stores/course'
import { appMessage } from '@/utils/feedback'
import { useTeacherKnowledgeManage } from '../useTeacherKnowledgeManage'

const getKnowledgePointsMock = vi.hoisted(() => vi.fn())
const getKnowledgeRelationsMock = vi.hoisted(() => vi.fn())
const createKnowledgeRelationMock = vi.hoisted(() => vi.fn())
const updateKnowledgeRelationMock = vi.hoisted(() => vi.fn())
const importKnowledgeMapMock = vi.hoisted(() => vi.fn())

vi.mock('@/api/teacher/knowledge', () => ({
  buildKnowledgeRagIndex: vi.fn(),
  createKnowledgePoint: vi.fn(),
  createKnowledgeRelation: createKnowledgeRelationMock,
  deleteKnowledgePoint: vi.fn(),
  deleteKnowledgeRelation: vi.fn(),
  exportKnowledgeMap: vi.fn(),
  getKnowledgeMapTemplate: vi.fn(),
  getKnowledgePointDetail: vi.fn(),
  getKnowledgePoints: getKnowledgePointsMock,
  getKnowledgeRelations: getKnowledgeRelationsMock,
  importKnowledgeMap: importKnowledgeMapMock,
  updateKnowledgeRelation: updateKnowledgeRelationMock,
  updateKnowledgePoint: vi.fn()
}))

vi.mock('@/utils/feedback', () => ({
  appDialog: {
    confirm: vi.fn().mockResolvedValue(undefined)
  },
  appMessage: {
    error: vi.fn(),
    info: vi.fn(),
    success: vi.fn(),
    warning: vi.fn()
  }
}))

vi.mock('vue-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-router')>()
  return {
    ...actual,
    useRoute: () => ({
      params: { courseId: '12' }
    })
  }
})

const TeacherKnowledgeManageProbe = defineComponent({
  setup() {
    return { state: useTeacherKnowledgeManage() }
  },
  template: '<div />'
})

async function flushPromises(): Promise<void> {
  await Promise.resolve()
  await Promise.resolve()
  await nextTick()
}

describe('views/teacher/useTeacherKnowledgeManage', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
    vi.clearAllMocks()

    const courseStore = useCourseStore()
    courseStore.selectCourse({ course_id: 12, course_name: '大数据技术' })

    getKnowledgePointsMock.mockResolvedValue({
      points: [
        { point_id: 1, point_name: 'A', chapter: '第一章', description: '起点' },
        { point_id: 2, point_name: 'B', chapter: '第二章', description: '终点' }
      ]
    })
    getKnowledgeRelationsMock.mockResolvedValue({
      relations: [
        {
          relation_id: 1,
          from_point_id: 1,
          from_point_name: 'A',
          to_point_id: 2,
          to_point_name: 'B',
          relation_type: 'prerequisite'
        }
      ]
    })
    importKnowledgeMapMock.mockResolvedValue({
      confirm_required: true,
      preview: {
        source_name: 'map.json',
        node_count: 1,
        edge_count: 0,
        chapter_count: 1,
        relation_types: [],
        preview_rows: [],
        row_errors: [],
        duplicate_names: [],
        impact_summary: {},
        can_confirm: true
      }
    })
    updateKnowledgeRelationMock.mockResolvedValue({ updated: true })
  })

  it('loads points, relations and graph data for the active course', async () => {
    const wrapper = mount(TeacherKnowledgeManageProbe)
    await flushPromises()
    await flushPromises()

    const viewModel = wrapper.vm as unknown as {
      state: ReturnType<typeof useTeacherKnowledgeManage>
    }

    expect(viewModel.state.knowledgePointRows.value).toHaveLength(2)
    expect(viewModel.state.knowledgeRelationRows.value[0].relationLabel).toBe('先修关系')
    expect(viewModel.state.graphData.value.nodes).toHaveLength(2)
    expect(getKnowledgePointsMock).toHaveBeenCalledWith(12)

    wrapper.unmount()
  })

  it('blocks prerequisite cycles before calling the relation API', async () => {
    const wrapper = mount(TeacherKnowledgeManageProbe)
    await flushPromises()
    await flushPromises()

    const viewModel = wrapper.vm as unknown as {
      state: ReturnType<typeof useTeacherKnowledgeManage>
    }
    viewModel.state.addRelation()
    viewModel.state.relationForm.fromPointId = '2'
    viewModel.state.relationForm.toPointId = '1'
    viewModel.state.relationForm.relationTypeText = 'prerequisite'

    await viewModel.state.submitRelationForm()

    expect(createKnowledgeRelationMock).not.toHaveBeenCalled()
    expect(appMessage.warning).toHaveBeenCalledWith('先修关系不能形成环路')

    wrapper.unmount()
  })

  it('stores server import preview before confirmation', async () => {
    const wrapper = mount(TeacherKnowledgeManageProbe)
    await flushPromises()
    await flushPromises()

    const viewModel = wrapper.vm as unknown as {
      state: ReturnType<typeof useTeacherKnowledgeManage>
    }
    viewModel.state.importFile.value = new File(['{}'], 'map.json', { type: 'application/json' })

    await viewModel.state.previewImport()

    expect(importKnowledgeMapMock).toHaveBeenCalledWith(12, expect.any(File), false)
    expect(viewModel.state.importPreview.value?.canConfirm).toBe(true)

    wrapper.unmount()
  })

  it('uses the relation update endpoint when editing an existing relation', async () => {
    const wrapper = mount(TeacherKnowledgeManageProbe)
    await flushPromises()
    await flushPromises()

    const viewModel = wrapper.vm as unknown as {
      state: ReturnType<typeof useTeacherKnowledgeManage>
    }
    viewModel.state.editRelation(viewModel.state.knowledgeRelationRows.value[0])
    viewModel.state.relationForm.relationTypeText = 'related'

    await viewModel.state.submitRelationForm()

    expect(updateKnowledgeRelationMock).toHaveBeenCalledWith('1', expect.objectContaining({
      course_id: 12,
      from_point_id: '1',
      to_point_id: '2',
      relation_type: 'related'
    }))
    expect(createKnowledgeRelationMock).not.toHaveBeenCalled()

    wrapper.unmount()
  })
})
