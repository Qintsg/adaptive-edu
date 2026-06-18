/**
 * 离开确认 composable 单元测试。
 *
 * :Project: adaptive-edu
 * :File: useLeaveConfirm.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-13
 */
import { defineComponent, ref } from 'vue'
import { mount } from '@vue/test-utils'

import { useLeaveConfirm, type UseLeaveConfirmReturn } from '../useLeaveConfirm'

vi.mock('vue-router', () => ({
  onBeforeRouteLeave: vi.fn()
}))

interface LeaveConfirmProbeState {
  shouldBlock: boolean
  leaveConfirm: UseLeaveConfirmReturn
}

const LeaveConfirmProbe = defineComponent({
  setup() {
    const shouldBlock = ref(true)
    const leaveConfirm = useLeaveConfirm({ shouldBlock })
    return {
      shouldBlock,
      leaveConfirm
    }
  },
  template: '<div />'
})

describe('composables/useLeaveConfirm', () => {
  it('blocks browser unload only when the guard condition is true', () => {
    const wrapper = mount(LeaveConfirmProbe)
    const state = wrapper.vm as unknown as LeaveConfirmProbeState
    const event = new Event('beforeunload', { cancelable: true }) as BeforeUnloadEvent

    expect(state.leaveConfirm.handleBeforeUnload(event)).toBe('')
    expect(event.defaultPrevented).toBe(true)

    state.shouldBlock = false
    const nextEvent = new Event('beforeunload', { cancelable: true }) as BeforeUnloadEvent
    expect(state.leaveConfirm.handleBeforeUnload(nextEvent)).toBeUndefined()
    expect(nextEvent.defaultPrevented).toBe(false)
  })
})
