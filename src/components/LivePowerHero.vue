<script setup lang="ts">
import { computed } from 'vue'
import { ArrowDownToLineIcon, ArrowUpFromLineIcon, BatteryChargingIcon, ZapIcon } from '@lucide/vue'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { ago, batteryStatusLabel, isNum, num, powerParts } from '@/lib/format'
import { useLiveStore } from '@/stores/live'
import { useSettingsStore } from '@/stores/settings'

const live = useLiveStore()
const settings = useSettingsStore()

const p = computed(() => live.m?.power_w)
const parts = computed(() => powerParts(p.value))
const exporting = computed(() => isNum(p.value) && p.value < 0)
const battery = computed(() => live.data?.agent?.battery ?? null)
const batteryLow = computed(() => (battery.value?.percentage ?? 100) < 30)
const cardTone = computed(() =>
  !isNum(p.value) ? '' : exporting.value ? 'bg-[var(--chart-3)]/10' : 'bg-[var(--chart-1)]/10',
)
const tariffLabel = computed(() => {
  const t = live.m?.tariff
  if (!isNum(t)) return null
  const s = settings.settings
  return t === 1 ? `T1 · ${s.tariff1Label}` : t === 2 ? `T2 · ${s.tariff2Label}` : `T${t}`
})
</script>

<template>
  <Card class="relative overflow-hidden" :class="cardTone">
    <CardContent class="flex h-full flex-col justify-between gap-6">
      <div class="flex items-start justify-between gap-3">
        <div class="flex items-center gap-2">
          <div class="bg-primary/10 text-primary flex size-8 items-center justify-center rounded-sm">
            <ZapIcon class="size-4" />
          </div>
          <span class="text-muted-foreground text-sm font-medium">Huidig vermogen</span>
        </div>
        <div class="flex flex-wrap items-center justify-end gap-2">
          <Badge v-if="battery" :variant="batteryLow ? 'destructive' : 'outline'">
            <BatteryChargingIcon />
            {{ battery.percentage }}% · {{ batteryStatusLabel(battery.status) }}
          </Badge>
          <Badge v-if="tariffLabel" variant="outline">{{ tariffLabel }}</Badge>
        </div>
      </div>

      <div>
        <Skeleton v-if="!live.data" class="h-14 w-48" />
        <div v-else class="flex items-baseline gap-2">
          <span class="text-5xl font-semibold tracking-tight sm:text-6xl">{{ parts.value }}</span>
          <span class="text-muted-foreground text-xl">{{ parts.unit }}</span>
        </div>
        <div v-if="isNum(p)" class="mt-3 flex items-center gap-2 text-sm">
          <span
            class="inline-flex items-center gap-1.5 rounded-md px-2 py-1 font-medium"
            :class="exporting ? 'bg-[var(--chart-3)]/12' : 'bg-[var(--chart-1)]/12'"
          >
            <ArrowUpFromLineIcon v-if="exporting" class="size-4 text-[var(--chart-3)]" />
            <ArrowDownToLineIcon v-else class="size-4 text-[var(--chart-1)]" />
            {{ exporting ? 'Injectie naar het net' : 'Afname van het net' }}
          </span>
        </div>
      </div>

      <div class="text-muted-foreground grid grid-cols-2 gap-3 border-t pt-4 text-sm">
        <div>
          <p>Kwartiergemiddelde</p>
          <p class="text-foreground font-medium">{{ isNum(live.m?.average_power_15m_w) ? `${num(live.m!.average_power_15m_w! / 1000, 2, 2)} kW` : '–' }}</p>
        </div>
        <div>
          <p>Bijgewerkt</p>
          <p class="text-foreground font-medium">{{ ago(live.data?.updatedAt) }}</p>
        </div>
      </div>
    </CardContent>
  </Card>
</template>
