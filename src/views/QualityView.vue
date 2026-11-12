<script setup lang="ts">
import { computed, ref } from 'vue'
import type { EventItem, P1Measurement, PowerResponse } from '../../shared/types'
import ChartCard from '@/components/ChartCard.vue'
import EChart from '@/components/EChart.vue'
import EventList from '@/components/EventList.vue'
import PageHeader from '@/components/PageHeader.vue'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useApi } from '@/composables/useApi'
import { useChartTheme } from '@/composables/useChartTheme'
import { qs } from '@/lib/api'
import { multiLineOption, phaseSeries } from '@/lib/charts'
import { useLiveStore } from '@/stores/live'

const live = useLiveStore()
const { colors, base, axis } = useChartTheme()
const ctx = computed(() => ({ c: colors.value, base: base.value, axis: axis.value }))

const hours = ref('24')
const eventType = ref('all')

const power = useApi<PowerResponse>(
  () => {
    const now = Math.floor(Date.now() / 1000)
    return `/power${qs({ from: now - Number(hours.value) * 3600, to: now + 60 })}`
  },
  { deps: [hours], refreshMs: 120_000 },
)
const events = useApi<{ events: EventItem[] }>(
  () => `/events${qs({ limit: 200, type: eventType.value === 'all' ? undefined : eventType.value })}`,
  { deps: [eventType], refreshMs: 60_000 },
)

const pts = computed(() => power.data.value?.points ?? [])
const offset = computed(() => (power.data.value?.resolution === 'hour' ? 1800 : 30))
const fmt = computed(() => (Number(hours.value) > 24 ? 'd MMM' : 'HH:mm'))

const voltageChart = computed(() =>
  multiLineOption(ctx.value, phaseSeries(pts.value, ['voltage_l1', 'voltage_l2', 'voltage_l3'], colors.value.series, offset.value), {
    unit: 'V',
    decimals: 1,
    limits: [
      { value: 253, label: '+10% (253 V)' },
      { value: 207, label: '−10% (207 V)' },
    ],
    timeFormat: fmt.value,
    zoom: true,
  }),
)
const currentChart = computed(() =>
  multiLineOption(ctx.value, phaseSeries(pts.value, ['current_l1', 'current_l2', 'current_l3'], colors.value.series, offset.value), {
    unit: 'A',
    decimals: 1,
    timeFormat: fmt.value,
  }),
)
const freqChart = computed(() =>
  multiLineOption(
    ctx.value,
    [{ name: 'Frequentie', color: colors.value.series[0], data: pts.value.map((p) => [(p.ts + offset.value) * 1000, p.frequency] as [number, number | null]) }],
    { unit: 'Hz', decimals: 2, timeFormat: fmt.value },
  ),
)
const hasVoltage = computed(() => pts.value.some((p) => p.voltage_l1 != null))
const hasFreq = computed(() => pts.value.some((p) => p.frequency != null))

const counters = computed(() => {
  const m = live.m as P1Measurement | null
  return [1, 2, 3].map((i) => ({
    phase: `L${i}`,
    sag: m?.[`voltage_sag_l${i}_count` as keyof P1Measurement] as number | undefined,
    swell: m?.[`voltage_swell_l${i}_count` as keyof P1Measurement] as number | undefined,
  }))
})
</script>

<template>
  <div class="flex flex-col gap-6">
    <PageHeader title="Netkwaliteit" description="Spanning, stroom, frequentie en storingen zoals geregistreerd door je digitale meter.">
      <Tabs v-model="hours">
        <TabsList>
          <TabsTrigger value="6">6 u</TabsTrigger>
          <TabsTrigger value="24">24 u</TabsTrigger>
          <TabsTrigger value="72">3 d</TabsTrigger>
          <TabsTrigger value="168">7 d</TabsTrigger>
          <TabsTrigger value="720">30 d</TabsTrigger>
        </TabsList>
      </Tabs>
    </PageHeader>

    <ChartCard
      title="Spanning per fase"
      description="Grenzen volgens EN 50160: 230 V ± 10%"
      :loading="power.loading.value"
      :empty="!hasVoltage"
      empty-text="Je meter geeft geen spanning door."
      height="340px"
    >
      <EChart :option="voltageChart" aria-label="Lijngrafiek van de spanning per fase" />
    </ChartCard>

    <div class="grid gap-6 lg:grid-cols-2">
      <ChartCard title="Stroom per fase" description="Negatief = injectie" :loading="power.loading.value" :empty="!pts.some((p) => p.current_l1 != null)" height="260px">
        <EChart :option="currentChart" aria-label="Lijngrafiek van de stroom per fase" />
      </ChartCard>
      <ChartCard title="Netfrequentie" :loading="power.loading.value" :empty="!hasFreq" empty-text="Je meter geeft geen frequentie door (vaak enkel bij nieuwere meters)." height="260px">
        <EChart :option="freqChart" aria-label="Lijngrafiek van de netfrequentie" />
      </ChartCard>
    </div>

    <div class="grid gap-6 lg:grid-cols-3">
      <Card>
        <CardHeader>
          <CardTitle class="text-base font-semibold">Tellers van de meter</CardTitle>
          <CardDescription>Totaal sinds installatie van de meter</CardDescription>
        </CardHeader>
        <CardContent class="flex flex-col gap-4">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Fase</TableHead>
                <TableHead class="text-right">Dips</TableHead>
                <TableHead class="text-right">Pieken</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow v-for="c in counters" :key="c.phase">
                <TableCell>{{ c.phase }}</TableCell>
                <TableCell class="text-right tabular">{{ c.sag ?? '–' }}</TableCell>
                <TableCell class="text-right tabular">{{ c.swell ?? '–' }}</TableCell>
              </TableRow>
            </TableBody>
          </Table>
          <div class="grid grid-cols-2 gap-3 border-t pt-4 text-sm">
            <div>
              <p class="text-muted-foreground">Stroomonderbrekingen</p>
              <p class="text-2xl font-semibold">{{ live.m?.any_power_fail_count ?? '–' }}</p>
            </div>
            <div>
              <p class="text-muted-foreground">Lange onderbrekingen</p>
              <p class="text-2xl font-semibold">{{ live.m?.long_power_fail_count ?? '–' }}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card class="lg:col-span-2">
        <CardHeader class="flex flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle class="text-base font-semibold">Gebeurtenissen</CardTitle>
            <CardDescription>Gedetecteerd wanneer een teller van de meter stijgt</CardDescription>
          </div>
          <Select v-model="eventType">
            <SelectTrigger class="w-52" aria-label="Filter op type"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Alle types</SelectItem>
              <SelectItem value="voltage_sag">Spanningsdips</SelectItem>
              <SelectItem value="voltage_swell">Spanningspieken</SelectItem>
              <SelectItem value="power_fail">Stroomonderbrekingen</SelectItem>
              <SelectItem value="long_power_fail">Lange onderbrekingen</SelectItem>
              <SelectItem value="capacity_peak">Nieuwe maandpieken</SelectItem>
              <SelectItem value="agent_offline">Agent offline</SelectItem>
              <SelectItem value="agent_online">Agent online</SelectItem>
            </SelectContent>
          </Select>
        </CardHeader>
        <CardContent class="max-h-[420px] overflow-auto">
          <EventList :events="events.data.value?.events ?? []" />
        </CardContent>
      </Card>
    </div>
  </div>
</template>
