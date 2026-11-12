<script setup lang="ts">
import '@/lib/echarts'
import VChart from 'vue-echarts'
import type { EChartsCoreOption } from 'echarts/core'

defineProps<{ option: EChartsCoreOption; ariaLabel?: string }>()
</script>

<template>
  <VChart
    class="size-full"
    :option="option"
    autoresize
    :update-options="{ notMerge: true }"
    role="img"
    :aria-label="ariaLabel"
  />
</template>
