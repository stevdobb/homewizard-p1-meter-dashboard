<script setup lang="ts">
import type { Component } from 'vue'
import { computed } from 'vue'
import { ArrowDownRightIcon, ArrowUpRightIcon } from '@lucide/vue'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { isNum, num } from '@/lib/format'

const props = defineProps<{
  icon: Component
  title: string
  value: string
  unit?: string
  sub?: string
  tone?: 'default' | 'import' | 'export' | 'gas'
  /** procentuele wijziging t.o.v. vergelijkingsperiode */
  change?: number | null
  changeLabel?: string
  /** true als een stijging slecht is (verbruik, kosten) */
  increaseIsBad?: boolean
  loading?: boolean
}>()

const trend = computed(() => {
  if (!isNum(props.change)) return null
  const up = props.change >= 0
  const bad = props.increaseIsBad ? up : !up
  return { up, bad, text: `${up ? '+' : ''}${num(props.change, 1, 1)}%` }
})
const iconTone = computed(() => ({
  default: 'bg-primary/10 text-primary',
  import: 'bg-[var(--chart-1)]/12 text-[var(--chart-1)]',
  export: 'bg-[var(--chart-3)]/12 text-[var(--chart-3)]',
  gas: 'bg-[var(--chart-3)]/12 text-[var(--chart-3)]',
}[props.tone ?? 'default']))
</script>

<template>
  <Card class="gap-4">
    <CardHeader class="flex items-center gap-2">
      <div class="flex size-8 shrink-0 items-center justify-center rounded-sm" :class="iconTone">
        <component :is="icon" class="size-4" />
      </div>
      <span class="text-muted-foreground text-sm font-medium">{{ title }}</span>
    </CardHeader>
    <CardContent class="flex flex-col gap-1.5">
      <Skeleton v-if="loading" class="h-8 w-28" />
      <div v-else class="flex items-baseline gap-1.5">
        <span class="text-2xl font-semibold tracking-tight">{{ value }}</span>
        <span v-if="unit" class="text-muted-foreground text-sm">{{ unit }}</span>
      </div>
      <p class="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
        <span
          v-if="trend"
          class="inline-flex items-center gap-0.5 font-medium"
          :class="trend.bad ? 'text-[var(--critical)]' : 'text-[var(--good-text)]'"
        >
          <ArrowUpRightIcon v-if="trend.up" class="size-3.5" />
          <ArrowDownRightIcon v-else class="size-3.5" />
          {{ trend.text }}
        </span>
        <span v-if="trend && changeLabel" class="text-muted-foreground">{{ changeLabel }}</span>
        <span v-if="sub" class="text-muted-foreground">{{ sub }}</span>
      </p>
    </CardContent>
  </Card>
</template>
