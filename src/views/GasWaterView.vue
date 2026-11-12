<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { DropletsIcon, EuroIcon, FlameIcon, GaugeIcon } from '@lucide/vue'
import type { EnergyResponse } from '../../shared/types'
import ChartCard from '@/components/ChartCard.vue'
import EChart from '@/components/EChart.vue'
import PageHeader from '@/components/PageHeader.vue'
import PeriodNav from '@/components/PeriodNav.vue'
import StatCard from '@/components/StatCard.vue'
import { useApi } from '@/composables/useApi'
import { useChartTheme } from '@/composables/useChartTheme'
import { usePeriod } from '@/composables/usePeriod'
import { qs } from '@/lib/api'
import { singleBarOption } from '@/lib/charts'
import { meterTime, money, num } from '@/lib/format'
import { useLiveStore } from '@/stores/live'
import { useSettingsStore } from '@/stores/settings'

const live = useLiveStore()
const settingsStore = useSettingsStore()
const s = computed(() => settingsStore.settings)
onMounted(() => settingsStore.load().catch(() => {}))

const { colors, base, axis } = useChartTheme()
const ctx = computed(() => ({ c: colors.value, base: base.value, axis: axis.value }))
const { mode, range, label, isCurrent, shift, today, bucket } = usePeriod('month')

const energy = useApi<EnergyResponse>(
  () => `/energy${qs({ period: bucket.value, from: range.value.from, to: range.value.to })}`,
  { deps: [range, bucket], refreshMs: 300_000 },
)
const buckets = computed(() => energy.data.value?.buckets ?? [])
const totals = computed(() => energy.data.value?.totals)

const gasMeter = computed(() => live.m?.external?.find((e) => e.type === 'gas_meter'))
const waterMeter = computed(() => live.m?.external?.find((e) => e.type === 'water_meter'))

const gasChart = computed(() => singleBarOption(ctx.value, buckets.value, bucket.value, 'gas_m3', { name: 'Gas', unit: 'm³', decimals: 3 }))
const waterChart = computed(() => singleBarOption(ctx.value, buckets.value, bucket.value, 'water_m3', { name: 'Water', unit: 'm³', decimals: 3 }))
const hasGas = computed(() => buckets.value.some((b) => b.gas_m3 != null))
const hasWater = computed(() => buckets.value.some((b) => b.water_m3 != null))
</script>

<template>
  <div class="flex flex-col gap-6">
    <PageHeader title="Gas & water" description="Gekoppelde meters die hun data via de P1-poort doorgeven (gas: meestal elke 5 minuten)." />

    <PeriodNav v-model:mode="mode" :label="label" :is-current="isCurrent" @shift="shift" @today="today" />

    <div class="grid grid-cols-2 gap-3 sm:gap-6 xl:grid-cols-4">
      <StatCard :icon="FlameIcon" title="Gasverbruik" :value="num(totals?.gas_m3, 3, 3)" unit="m³" :loading="energy.loading.value" :sub="`≈ ${money((totals?.gas_m3 ?? 0) * s.priceGas, s.currency)}`" />
      <StatCard :icon="GaugeIcon" title="Gasmeterstand" :value="num(gasMeter?.value, 3, 3)" unit="m³" :sub="gasMeter ? meterTime(gasMeter.timestamp, 'd MMM HH:mm') : 'Geen gasmeter gevonden'" />
      <StatCard :icon="DropletsIcon" title="Waterverbruik" :value="num(totals?.water_m3, 3, 3)" unit="m³" :loading="energy.loading.value" :sub="`≈ ${money((totals?.water_m3 ?? 0) * s.priceWater, s.currency)}`" />
      <StatCard :icon="EuroIcon" title="Watermeterstand" :value="num(waterMeter?.value, 3, 3)" unit="m³" :sub="waterMeter ? meterTime(waterMeter.timestamp, 'd MMM HH:mm') : 'Geen watermeter gevonden'" />
    </div>

    <div class="grid gap-6 xl:grid-cols-2">
      <ChartCard title="Gasverbruik" :loading="energy.loading.value" :empty="!hasGas" empty-text="Geen gasdata in deze periode." height="300px">
        <EChart :option="gasChart" aria-label="Staafdiagram van het gasverbruik" />
      </ChartCard>
      <ChartCard title="Waterverbruik" :loading="energy.loading.value" :empty="!hasWater" empty-text="Geen waterdata in deze periode (een watermeter moet gekoppeld zijn aan de P1-meter)." height="300px">
        <EChart :option="waterChart" aria-label="Staafdiagram van het waterverbruik" />
      </ChartCard>
    </div>
  </div>
</template>
