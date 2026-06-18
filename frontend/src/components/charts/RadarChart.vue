<template>
  <div class="radar-chart-wrapper">
    <div ref="chartRef" class="chart-container" :style="{ height: height }"></div>

    <!-- 空状态 -->
    <div v-if="!hasData" class="empty-overlay">
      <AppIcon name="DataAnalysis" :size="48" color="var(--text-placeholder)" />
      <p>暂无数据</p>
    </div>
  </div>
</template>

<script setup>
/**
 * 雷达图组件。
 *
 * :Project: adaptive-edu
 * :File: RadarChart.vue
 * :Author: Qintsg
 * :Date: 2026-06-12
 */
import { computed, ref, watch } from 'vue'
import AppIcon from '@/components/common/AppIcon.vue'
import { useEChart } from '@/composables/useEChart'
import { getFluentEChartColors, withAlpha } from '@/theme/echarts'

const props = defineProps({
  data: {
    type: Array,
    default: () => []
  },
  max: {
    type: Number,
    default: 100
  },
  height: {
    type: String,
    default: '300px'
  },
  color: {
    type: String,
    default: ''
  },
  title: {
    type: String,
    default: ''
  },
  showValue: {
    type: Boolean,
    default: true
  },
  animation: {
    type: Boolean,
    default: true
  }
})

const chartRef = ref(null)

const hasData = computed(() => props.data && props.data.length > 0)

const indicators = computed(() =>
  props.data.map(item => ({
    name: item.name,
    min: item.min ?? 0,
    max: item.max || props.max
  }))
)

const values = computed(() => props.data.map(item => item.value))

const getChartColor = (mode) => props.color || getFluentEChartColors(mode, chartRef.value).brand

const getOption = (mode) => {
  if (!hasData.value) {
    return null
  }

  const colors = getFluentEChartColors(mode, chartRef.value)
  const chartColor = getChartColor(mode)

  return {
    backgroundColor: 'transparent',
    title: props.title ? {
      text: props.title,
      left: 'center',
      top: 10,
      textStyle: {
        fontSize: 16,
        fontWeight: 500,
        color: colors.textPrimary
      }
    } : undefined,
    tooltip: {
      trigger: 'item',
      backgroundColor: colors.tooltipBackground,
      borderColor: colors.tooltipBorder,
      borderWidth: 1,
      textStyle: {
        color: colors.textPrimary
      },
      formatter: () => {
        const data = props.data
        let html = `<div style="padding: 4px 8px;">`
        data.forEach((item) => {
          const max = item.max || props.max
          const percent = ((item.value / max) * 100).toFixed(1)
          html += `
            <div style="margin: 4px 0;">
              <span style="display: inline-block; width: 8px; height: 8px;
                     background: ${chartColor}; border-radius: 50%; margin-right: 8px;">
              </span>
              ${item.name}: ${item.value} / ${max} (${percent}%)
            </div>
          `
        })
        html += '</div>'
        return html
      }
    },
    radar: {
      indicator: indicators.value,
      shape: 'polygon',
      splitNumber: 5,
      center: ['50%', '55%'],
      radius: '65%',
      axisName: {
        color: colors.textSecondary,
        fontSize: 12,
        padding: [3, 5]
      },
      axisLabel: {
        show: false
      },
      axisTick: {
        show: false
      },
      splitLine: {
        lineStyle: {
          color: colors.splitLine,
          type: 'dashed'
        }
      },
      splitArea: {
        show: true,
        areaStyle: {
          color: [withAlpha(chartColor, 0.03), withAlpha(chartColor, 0.07)]
        }
      },
      axisLine: {
        lineStyle: {
          color: colors.splitLine
        }
      }
    },
    series: [{
      type: 'radar',
      data: [{
        value: values.value,
        name: '能力值',
        symbol: 'circle',
        symbolSize: 6,
        lineStyle: {
          width: 2,
          color: chartColor
        },
        areaStyle: {
          color: {
            type: 'radial',
            x: 0.5,
            y: 0.5,
            r: 0.5,
            colorStops: [
              { offset: 0, color: withAlpha(chartColor, 0.28) },
              { offset: 1, color: withAlpha(chartColor, 0.08) }
            ]
          }
        },
        itemStyle: {
          color: chartColor,
          borderColor: colors.itemBorder,
          borderWidth: 2
        },
        label: props.showValue ? {
          show: true,
          formatter: '{c}',
          color: colors.textSecondary,
          fontSize: 11
        } : undefined
      }],
      animationDuration: props.animation ? 1000 : 0,
      animationEasing: 'elasticOut'
    }]
  }
}

const {
  refresh: updateChart,
  resize: handleResize
} = useEChart(chartRef, (mode) => getOption(mode))

watch(() => props.data, () => {
  updateChart()
}, { deep: true })

watch(() => props.color, updateChart)

defineExpose({
  refresh: updateChart,
  resize: handleResize
})
</script>

<style scoped>
.radar-chart-wrapper {
  position: relative;
  width: 100%;
  background: var(--bg-card);
  border-radius: var(--radius-base);
  padding: 16px;
  animation: fadeIn 0.5s ease-out;
}

.chart-container {
  width: 100%;
}

.empty-overlay {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  background: var(--bg-elevated);
  border-radius: var(--radius-base);
}

.empty-overlay p {
  margin-top: 12px;
  color: var(--text-placeholder);
  font-size: var(--font-size-sm);
}

@keyframes fadeIn {
  from {
    opacity: 0;
    transform: scale(0.95);
  }

  to {
    opacity: 1;
    transform: scale(1);
  }
}
</style>
