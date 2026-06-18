/**
 * 管理端激活码管理视图测试。
 *
 * :Project: adaptive-edu
 * :File: ActivationCodeView.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-17
 */
import { mount } from '@vue/test-utils'
import { h, nextTick, type SetupContext } from 'vue'

import ActivationCodeView from '../../ActivationCodeView.vue'
import { generateActivationCodes, getActivationCodes } from '@/api/admin/activation'

const pushedRoutes: unknown[] = []
const capturedTableRows: unknown[][] = []
const capturedGeneratedCodeProps: Array<{ show: boolean; codes: string[] }> = []

vi.mock('@/api/admin/activation', () => ({
  getActivationCodes: vi.fn().mockResolvedValue({
    total: 1,
    codes: [
      {
        id: 101,
        code: 'USED0001',
        code_type: 'teacher',
        is_used: true,
        used_at: null,
        expires_at: null
      }
    ]
  }),
  batchDeleteActivationCodes: vi.fn(),
  deleteActivationCode: vi.fn(),
  exportActivationCodes: vi.fn(),
  generateActivationCodes: vi.fn().mockResolvedValue({
    codes: [
      { code: 'NEWCODE01' },
      { code: 'NEWCODE02' }
    ]
  })
}))

vi.mock('@/utils/feedback', () => ({
  appDialog: {
    confirm: vi.fn()
  },
  appMessage: {
    error: vi.fn(),
    success: vi.fn(),
    warning: vi.fn()
  }
}))

vi.mock('@/utils/csv', () => ({
  downloadFile: vi.fn()
}))

vi.mock('vue-router', () => ({
  useRouter: () => ({
    push: (route: unknown) => {
      pushedRoutes.push(route)
      return Promise.resolve()
    }
  })
}))

const StubComponent = {
  name: 'StubComponent',
  template: '<div><slot /><slot name="icon" /><slot name="start" /><slot name="end" /><slot name="footer" /></div>'
}

const ButtonStub = {
  name: 'ButtonStub',
  emits: ['click'],
  template: '<button type="button" @click="$emit(\'click\')"><slot /><slot name="icon" /></button>'
}

const FormStub = {
  name: 'FormStub',
  setup(_props: unknown, { expose, slots }: SetupContext) {
    expose({
      validate: () => Promise.resolve(),
      restoreValidation: vi.fn()
    })
    return () => slots.default?.()
  }
}

const DataTableStub = {
  name: 'DataTableStub',
  props: {
    data: {
      type: Array,
      default: () => []
    }
  },
  setup(props) {
    return () => {
      capturedTableRows.push(props.data)
      return null
    }
  }
}

const GeneratedCodesModalStub = {
  name: 'GeneratedCodesModalStub',
  props: {
    show: {
      type: Boolean,
      default: false
    },
    codes: {
      type: Array,
      default: () => []
    }
  },
  emits: ['update:show'],
  setup(props, { emit }: SetupContext) {
    return () => {
      capturedGeneratedCodeProps.push({
        show: props.show,
        codes: [...props.codes]
      })
      return props.show
        ? h('button', { type: 'button', onClick: () => emit('update:show', false) }, '关闭生成结果')
        : null
    }
  }
}

describe('views/admin/ActivationCodeView', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    pushedRoutes.length = 0
    capturedTableRows.length = 0
    capturedGeneratedCodeProps.length = 0
  })

  it('normalizes backend is_used payload as used status', async () => {
    mount(ActivationCodeView, {
      global: {
        stubs: {
          AdminTableBatchBar: StubComponent,
          AppIcon: StubComponent,
          GeneratedActivationCodesModal: GeneratedCodesModalStub,
          NButton: ButtonStub,
          NCard: StubComponent,
          NDataTable: DataTableStub,
          NDatePicker: StubComponent,
          NForm: FormStub,
          NFormItem: StubComponent,
          NInput: StubComponent,
          NInputNumber: StubComponent,
          NModal: StubComponent,
          NSelect: StubComponent,
          ToolbarRow: StubComponent
        }
      }
    })

    await nextTick()
    await Promise.resolve()
    await nextTick()

    expect(getActivationCodes).toHaveBeenCalledWith({ page: 1, page_size: 10 })
    expect(capturedTableRows[capturedTableRows.length - 1]).toEqual([
      expect.objectContaining({
        code: 'USED0001',
        status: 'used'
      })
    ])
  })

  it('clears generated codes after the generated result modal closes', async () => {
    const wrapper = mount(ActivationCodeView, {
      global: {
        stubs: {
          AdminTableBatchBar: StubComponent,
          AppIcon: StubComponent,
          GeneratedActivationCodesModal: GeneratedCodesModalStub,
          NButton: ButtonStub,
          NCard: StubComponent,
          NDataTable: DataTableStub,
          NDatePicker: StubComponent,
          NForm: FormStub,
          NFormItem: StubComponent,
          NInput: StubComponent,
          NInputNumber: StubComponent,
          NModal: StubComponent,
          NSelect: StubComponent,
          ToolbarRow: StubComponent
        }
      }
    })

    await nextTick()
    await Promise.resolve()
    await wrapper.findAll('button').find(button => button.text() === '生成')?.trigger('click')
    await Promise.resolve()
    await nextTick()

    expect(generateActivationCodes).toHaveBeenCalled()
    expect(capturedGeneratedCodeProps).toContainEqual({
      show: true,
      codes: ['NEWCODE01', 'NEWCODE02']
    })

    await wrapper.findAll('button').find(button => button.text() === '关闭生成结果')?.trigger('click')
    await nextTick()

    expect(capturedGeneratedCodeProps[capturedGeneratedCodeProps.length - 1]).toEqual({
      show: false,
      codes: []
    })
  })
})
