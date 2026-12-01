<script setup lang="ts">
import { computed } from 'vue'
import type { P1Measurement } from '../../shared/types'
import { amp, isNum, power, volt } from '@/lib/format'

const props = defineProps<{ m: P1Measurement | null; detailed?: boolean }>()

const phases = computed(() => {
  const m = props.m
  if (!m) return []
  const phase = {
    name: 'L3',
    p: m.power_l3_w ?? m.power_w,
    v: m.voltage_l3_v ?? m.voltage_v,
    a: m.current_l3_a ?? m.current_a,
  }
  return isNum(phase.p) || isNum(phase.v) || isNum(phase.a) ? [phase] : []
})

// Schaal: 25 A × 230 V per fase, of hoger als het verbruik dat overschrijdt
const scale = computed(() => Math.max(5750, ...phases.value.map((x) => Math.abs(x.p ?? 0))))
</script>

<template>
  <div v-if="phases.length" class="flex flex-col gap-4">
    <div v-for="ph in phases" :key="ph.name" class="flex flex-col gap-1.5">
      <div class="flex items-baseline justify-between gap-2 text-sm">
        <span class="font-medium">{{ ph.name }}</span>
        <span class="tabular">
          <span class="font-semibold">{{ power(ph.p) }}</span>
          <span v-if="isNum(ph.p) && ph.p < 0" class="text-muted-foreground"> injectie</span>
        </span>
      </div>
      <div class="bg-muted relative h-2 overflow-hidden rounded-full" role="presentation">
        <div
          class="absolute inset-y-0 left-0 rounded-full transition-[width] duration-500"
          :style="{
            width: `${Math.min(100, (Math.abs(ph.p ?? 0) / scale) * 100)}%`,
            background: isNum(ph.p) && ph.p < 0 ? 'var(--chart-3)' : 'var(--chart-1)',
          }"
        />
      </div>
      <div v-if="detailed !== false" class="text-muted-foreground flex justify-between text-xs tabular">
        <span>{{ volt(ph.v) }}</span>
        <span>{{ amp(ph.a) }}</span>
      </div>
    </div>
    <div class="text-muted-foreground flex gap-4 text-xs">
      <span class="inline-flex items-center gap-1.5"><span class="size-2 rounded-sm bg-[var(--chart-1)]" />Afname</span>
      <span class="inline-flex items-center gap-1.5"><span class="size-2 rounded-sm bg-[var(--chart-3)]" />Injectie</span>
    </div>
  </div>
  <p v-else class="text-muted-foreground text-sm">Geen fasegegevens beschikbaar.</p>
</template>
