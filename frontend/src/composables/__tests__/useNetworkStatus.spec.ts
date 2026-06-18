/**
 * 浏览器在线状态监听单元测试。
 *
 * :Project: adaptive-edu
 * :File: useNetworkStatus.spec.ts
 * :Author: Qintsg
 * :Date: 2026-06-13
 */
import { defineComponent, nextTick } from 'vue'
import { mount } from '@vue/test-utils'

import { useNetworkStatus } from '../useNetworkStatus'

function setNavigatorOnline(value: boolean): void {
  Object.defineProperty(navigator, 'onLine', {
    configurable: true,
    get: () => value
  })
}

const NetworkStatusProbe = defineComponent({
  setup() {
    return useNetworkStatus()
  },
  template: '<div>{{ isOnline }}</div>'
})

describe('composables/useNetworkStatus', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('updates status from online and offline browser events', async () => {
    setNavigatorOnline(true)
    const wrapper = mount(NetworkStatusProbe)

    expect(wrapper.text()).toBe('true')

    setNavigatorOnline(false)
    window.dispatchEvent(new Event('offline'))
    await nextTick()

    expect(wrapper.text()).toBe('false')

    setNavigatorOnline(true)
    window.dispatchEvent(new Event('online'))
    await nextTick()

    expect(wrapper.text()).toBe('true')
  })

  it('removes event listeners on unmount', () => {
    const addSpy = vi.spyOn(window, 'addEventListener')
    const removeSpy = vi.spyOn(window, 'removeEventListener')

    setNavigatorOnline(true)
    const wrapper = mount(NetworkStatusProbe)
    wrapper.unmount()

    expect(addSpy).toHaveBeenCalledWith('online', expect.any(Function))
    expect(addSpy).toHaveBeenCalledWith('offline', expect.any(Function))
    expect(removeSpy).toHaveBeenCalledWith('online', expect.any(Function))
    expect(removeSpy).toHaveBeenCalledWith('offline', expect.any(Function))
  })
})
