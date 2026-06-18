/**
 * 激活码生成结果弹窗测试。
 *
 * :Project: adaptive-edu
 * :File: GeneratedActivationCodesModal.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-17
 */
import { mount } from '@vue/test-utils'

import GeneratedActivationCodesModal from '../GeneratedActivationCodesModal.vue'
import { downloadFile } from '@/utils/csv'

vi.mock('@/utils/csv', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/utils/csv')>()
  return {
    ...actual,
    downloadFile: vi.fn()
  }
})

vi.mock('@/utils/feedback', () => ({
  appMessage: {
    success: vi.fn(),
    warning: vi.fn()
  }
}))

const StubContainer = {
  name: 'StubContainer',
  template: '<div><slot /><slot name="footer" /></div>'
}

const StubButton = {
  name: 'StubButton',
  emits: ['click'],
  template: '<button type="button" @click="$emit(\'click\')"><slot /></button>'
}

const StubCode = {
  name: 'StubCode',
  props: {
    code: {
      type: String,
      default: ''
    }
  },
  template: '<code>{{ code }}</code>'
}

describe('GeneratedActivationCodesModal', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('exports only the generated activation codes', async () => {
    const wrapper = mount(GeneratedActivationCodesModal, {
      props: {
        show: true,
        codes: ['A1B2C3D4', 'E5F6G7H8']
      },
      global: {
        stubs: {
          NModal: StubContainer,
          NAlert: StubContainer,
          NButton: StubButton,
          NCode: StubCode,
          NScrollbar: StubContainer
        }
      }
    })

    await wrapper.findAll('button').find(button => button.text() === '导出本次生成')?.trigger('click')

    expect(downloadFile).toHaveBeenCalledWith(
      expect.stringContaining('A1B2C3D4'),
      'activation-codes-generated.csv'
    )
  })
})
