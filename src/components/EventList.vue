<script setup lang="ts">
import type { Component } from 'vue'
import {
  GaugeIcon,
  PlugZapIcon,
  TrendingDownIcon,
  TrendingUpIcon,
  UnplugIcon,
  WifiIcon,
  WifiOffIcon,
  ZapOffIcon,
} from '@lucide/vue'
import type { EventItem } from '../../shared/types'
import { dateTime } from '@/lib/format'

defineProps<{ events: EventItem[]; compact?: boolean }>()

const META: Record<string, { icon: Component; tone: string; label: string }> = {
  voltage_sag: { icon: TrendingDownIcon, tone: 'text-[var(--serious)]', label: 'Spanningsdip' },
  voltage_swell: { icon: TrendingUpIcon, tone: 'text-[var(--serious)]', label: 'Spanningspiek' },
  power_fail: { icon: ZapOffIcon, tone: 'text-[var(--critical)]', label: 'Onderbreking' },
  long_power_fail: { icon: UnplugIcon, tone: 'text-[var(--critical)]', label: 'Lange onderbreking' },
  capacity_peak: { icon: GaugeIcon, tone: 'text-[var(--warning)]', label: 'Maandpiek' },
  agent_offline: { icon: WifiOffIcon, tone: 'text-[var(--critical)]', label: 'Agent offline' },
  agent_online: { icon: WifiIcon, tone: 'text-[var(--good)]', label: 'Agent online' },
}
const meta = (t: string) => META[t] ?? { icon: PlugZapIcon, tone: 'text-muted-foreground', label: t }
</script>

<template>
  <ul v-if="events.length" class="flex flex-col divide-y">
    <li v-for="e in events" :key="e.id" class="flex items-start gap-3 py-2.5 first:pt-0 last:pb-0">
      <div class="bg-muted flex size-8 shrink-0 items-center justify-center rounded-md">
        <component :is="meta(e.type).icon" class="size-4" :class="meta(e.type).tone" />
      </div>
      <div class="min-w-0 flex-1">
        <p class="text-sm font-medium">{{ e.detail }}</p>
        <p class="text-muted-foreground text-xs">
          {{ dateTime(e.ts, compact ? 'd MMM HH:mm' : 'EEEE d MMMM yyyy HH:mm') }}
          <template v-if="e.value != null && !compact && e.type !== 'capacity_peak'"> · teller {{ e.value }}</template>
        </p>
      </div>
    </li>
  </ul>
  <p v-else class="text-muted-foreground text-sm">Nog geen gebeurtenissen geregistreerd.</p>
</template>
