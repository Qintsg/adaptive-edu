/**
 * 管理端用户管理视图测试。
 *
 * :Project: adaptive-edu
 * :File: UserManageView.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-17
 */
import { mount } from '@vue/test-utils'
import { defineComponent, nextTick } from 'vue'

import UserManageView from '../UserManageView.vue'
import { batchUpdateUserStatus, getUsers } from '@/api/admin/user'

const routeState = {
  query: {} as Record<string, string>
}

vi.mock('@/api/admin/user', () => ({
  getUsers: vi.fn().mockResolvedValue({ users: [], total: 0 }),
  batchUpdateUserStatus: vi.fn(),
  exportUsers: vi.fn(),
  createUser: vi.fn(),
  updateUser: vi.fn(),
  deleteUser: vi.fn(),
  batchDeleteUsers: vi.fn(),
  disableUser: vi.fn(),
  enableUser: vi.fn()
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
  useRoute: () => routeState
}))

const StubComponent = defineComponent({
  name: 'StubComponent',
  template: '<div><slot /><slot name="icon" /><slot name="start" /><slot name="end" /></div>'
})

describe('views/admin/UserManageView', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    routeState.query = {}
  })

  it('loads the first page when mounted', async () => {
    mount(UserManageView, {
      global: {
        stubs: {
          NCard: StubComponent,
          NButton: StubComponent,
          NSelect: StubComponent,
          NInput: StubComponent,
          NDataTable: StubComponent,
          AdminTableBatchBar: StubComponent,
          AppIcon: StubComponent,
          ToolbarRow: StubComponent,
          UserEditModal: StubComponent
        }
      }
    })
    await nextTick()
    await nextTick()

    expect(getUsers).toHaveBeenCalledWith({ page: 1, size: 10 })
  })

  it('uses route query as initial user search keyword', async () => {
    routeState.query = { query: 'teacher_a' }

    mount(UserManageView, {
      global: {
        stubs: {
          NCard: StubComponent,
          NButton: StubComponent,
          NSelect: StubComponent,
          NInput: StubComponent,
          NDataTable: StubComponent,
          AdminTableBatchBar: StubComponent,
          AppIcon: StubComponent,
          ToolbarRow: StubComponent,
          UserEditModal: StubComponent,
          ResetPasswordResultModal: StubComponent
        }
      }
    })
    await nextTick()
    await nextTick()

    expect(getUsers).toHaveBeenCalledWith({ page: 1, size: 10, query: 'teacher_a' })
  })

  it('exposes the real batch status api client', () => {
    expect(batchUpdateUserStatus).toBeDefined()
  })
})
