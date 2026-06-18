/**
 * 通用内容卡片单元测试。
 *
 * :Project: adaptive-edu
 * :File: SectionCard.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-13
 */
import { mount } from '@vue/test-utils'

import SectionCard from '../SectionCard.vue'

describe('components/common/SectionCard', () => {
  it('renders ready content by default', () => {
    const wrapper = mount(SectionCard, {
      props: { title: '资源列表', description: '课程材料' },
      slots: { default: '<div class="ready-content">内容</div>' }
    })

    expect(wrapper.text()).toContain('资源列表')
    expect(wrapper.text()).toContain('课程材料')
    expect(wrapper.find('.ready-content').exists()).toBe(true)
  })

  it('renders empty guidance with action slot', () => {
    const wrapper = mount(SectionCard, {
      props: {
        status: 'empty',
        emptyTitle: '暂无学习资源',
        emptyDescription: '本课程暂未上传资源，可先去知识图谱了解结构。'
      },
      slots: { emptyAction: '<button>查看知识图谱</button>' }
    })

    expect(wrapper.text()).toContain('暂无学习资源')
    expect(wrapper.text()).toContain('本课程暂未上传资源')
    expect(wrapper.text()).toContain('查看知识图谱')
  })

  it('emits retry from default error state', async () => {
    const wrapper = mount(SectionCard, {
      props: {
        status: 'error',
        errorTitle: '日志加载失败',
        retryText: '重新加载'
      }
    })

    await wrapper.get('button').trigger('click')

    expect(wrapper.text()).toContain('日志加载失败')
    expect(wrapper.emitted('retry')).toHaveLength(1)
  })
})
