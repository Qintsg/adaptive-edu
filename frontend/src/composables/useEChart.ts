/**
 * ECharts 实例生命周期收口。
 *
 * :Project: adaptive-edu
 * :File: useEChart.ts
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import {
  nextTick,
  onBeforeUnmount,
  onMounted,
  shallowRef,
  watch,
  type Ref,
  type ShallowRef
} from 'vue'
import {
  init,
  use,
  type ECharts,
  type EChartsCoreOption as EChartsOption,
  type EChartsInitOpts,
  type SetOptionOpts
} from 'echarts/core'
import {
  BarChart,
  GraphChart,
  RadarChart
} from 'echarts/charts'
import {
  GridComponent,
  LegendComponent,
  RadarComponent,
  TitleComponent,
  TooltipComponent,
  TransformComponent
} from 'echarts/components'
import {
  LabelLayout,
  UniversalTransition
} from 'echarts/features'
import { CanvasRenderer } from 'echarts/renderers'

import { useThemeStore } from '@/stores/theme'
import type { FluentThemeMode } from '@/theme/fluent-tokens'
import {
  getFluentEChartThemeName,
  registerFluentEChartThemes
} from '@/theme/echarts'

export type EChartOptionFactory = (
  mode: FluentThemeMode,
  chart: ECharts | null
) => EChartsOption | null | undefined

export interface UseEChartOptions {
  immediate?: boolean
  initOptions?: EChartsInitOpts
  setOptionOptions?: SetOptionOpts
}

export interface UseEChartReturn {
  chartInstance: ShallowRef<ECharts | null>
  refresh: () => void
  resize: () => void
  rebuild: () => void
  dispose: () => void
}

let coreModulesRegistered = false

/**
 * 注册当前产品实际用到的 ECharts 图表、组件和渲染器。
 *
 * :returns: 无返回值。
 */
function registerEChartCoreModules(): void {
  if (coreModulesRegistered) {
    return
  }

  use([
    BarChart,
    GraphChart,
    RadarChart,
    GridComponent,
    LegendComponent,
    RadarComponent,
    TitleComponent,
    TooltipComponent,
    TransformComponent,
    LabelLayout,
    UniversalTransition,
    CanvasRenderer
  ])
  coreModulesRegistered = true
}

/**
 * 管理 ECharts 初始化、更新、响应式缩放、主题重建与销毁。
 *
 * :param containerRef: 图表容器引用。
 * :param buildOption: 依据主题模式构建 ECharts option 的函数。
 * :param options: 初始化和 setOption 可选配置。
 * :returns: 图表实例与刷新/缩放/重建/销毁方法。
 */
export function useEChart(
  containerRef: Ref<HTMLElement | null>,
  buildOption: EChartOptionFactory,
  options: UseEChartOptions = {}
): UseEChartReturn {
  const themeStore = useThemeStore()
  const chartInstance = shallowRef<ECharts | null>(null)
  let resizeObserver: ResizeObserver | null = null
  let resizeFallbackAttached = false
  let observedElement: HTMLElement | null = null

  /**
   * 创建当前主题下的 ECharts 实例。
   *
   * :returns: ECharts 实例；容器未就绪时返回 null。
   */
  function createChart(): ECharts | null {
    if (!containerRef.value) {
      return null
    }

    registerEChartCoreModules()
    registerFluentEChartThemes()
    chartInstance.value = init(
      containerRef.value,
      getFluentEChartThemeName(themeStore.resolvedMode),
      {
        renderer: 'canvas',
        useDirtyRect: true,
        ...options.initOptions
      }
    )
    return chartInstance.value
  }

  /**
   * 释放图表实例。
   *
   * :returns: 无返回值。
   */
  function disposeChart(): void {
    chartInstance.value?.dispose()
    chartInstance.value = null
  }

  /**
   * 重新计算并设置图表 option。
   *
   * :returns: 无返回值。
   */
  function refresh(): void {
    const chart = chartInstance.value || createChart()
    if (!chart) {
      return
    }

    const option = buildOption(themeStore.resolvedMode, chart)
    if (!option) {
      return
    }

    chart.setOption(option, options.setOptionOptions ?? { notMerge: true })
  }

  /**
   * 通知图表按当前容器尺寸重排。
   *
   * :returns: 无返回值。
   */
  function resize(): void {
    chartInstance.value?.resize()
  }

  /**
   * 主题切换时销毁旧实例并以新主题重建。
   *
   * :returns: 无返回值。
   */
  function rebuild(): void {
    disposeChart()
    void nextTick(() => {
      refresh()
      resize()
    })
  }

  /**
   * 解绑尺寸监听。
   *
   * :returns: 无返回值。
   */
  function detachResizeObserver(): void {
    resizeObserver?.disconnect()
    resizeObserver = null
    observedElement = null
    if (resizeFallbackAttached) {
      window.removeEventListener('resize', resize)
      resizeFallbackAttached = false
    }
  }

  /**
   * 为当前容器绑定尺寸监听。
   *
   * :returns: 无返回值。
   */
  function attachResizeObserver(): void {
    if (!containerRef.value) {
      return
    }

    if (observedElement === containerRef.value) {
      return
    }

    detachResizeObserver()
    observedElement = containerRef.value

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', resize)
      resizeFallbackAttached = true
      return
    }

    resizeObserver = new ResizeObserver(() => {
      resize()
    })
    resizeObserver.observe(containerRef.value)
  }

  /**
   * 释放尺寸监听和图表实例。
   *
   * :returns: 无返回值。
   */
  function dispose(): void {
    detachResizeObserver()
    disposeChart()
  }

  onMounted(() => {
    void nextTick(() => {
      attachResizeObserver()
      if (options.immediate !== false) {
        refresh()
      }
    })
  })

  watch(
    () => themeStore.resolvedMode,
    () => {
      rebuild()
    }
  )

  watch(
    containerRef,
    (element) => {
      if (!element) {
        detachResizeObserver()
        disposeChart()
        return
      }

      attachResizeObserver()
      if (options.immediate !== false) {
        refresh()
        resize()
      }
    }
  )

  onBeforeUnmount(() => {
    dispose()
  })

  return {
    chartInstance,
    refresh,
    resize,
    rebuild,
    dispose
  }
}
