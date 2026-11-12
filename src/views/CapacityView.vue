<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { CalendarClockIcon, EuroIcon, GaugeIcon, TimerIcon } from '@lucide/vue'
import type { PeaksResponse } from '../../shared/types'
import ChartCard from '@/components/ChartCard.vue'
import EChart from '@/components/EChart.vue'
import PageHeader from '@/components/PageHeader.vue'
import StatCard from '@/components/StatCard.vue'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useApi } from '@/composables/useApi'
import { useChartTheme } from '@/composables/useChartTheme'
import { peaksOption, quarterOption } from '@/lib/charts'
import { isNum, meterTime, money, monthLabel, num } from '@/lib/format'
import { useLiveStore } from '@/stores/live'
import { useSettingsStore } from '@/stores/settings'

const live = useLiveStore()
const settingsStore = useSettingsStore()
const s = computed(() => settingsStore.settings)
onMounted(() => settingsStore.load().catch(() => {}))

const { colors, base, axis } = useChartTheme()
const ctx = computed(() => ({ c: colors.value, base: base.value, axis: axis.value }))
const peaks = useApi<PeaksResponse>(() => '/peaks', { refreshMs: 60_000 })
const p = computed(() => peaks.data.value)

const kw = (w: number | null | undefined) => (isNum(w) ? num(w / 1000, 2, 2) : '–')
const peaksChart = computed(() => peaksOption(ctx.value, p.value?.months ?? [], p.value?.rolling12mAvgKw ?? null))
const quarterChart = computed(() => quarterOption(ctx.value, p.value?.today15m ?? [], p.value?.currentMonthPeakW ?? null))

const minutesLeft = computed(() => 15 - (new Date().getMinutes() % 15))
const headroom = computed(() => {
  const peak = Math.max(p.value?.currentMonthPeakW ?? 0, 2500)
  const cur = live.m?.average_power_15m_w
  if (!isNum(cur)) return null
  return peak - cur
})
</script>

<template>
  <div class="flex flex-col gap-6">
    <PageHeader
      title="Capaciteitstarief"
      description="In Vlaanderen betaal je netkosten op basis van je hoogste kwartierpiek per maand (gemiddelde van de laatste 12 maanden, minimum 2,5 kW)."
    />

    <Alert v-if="p && !p.months.length">
      <AlertTitle>Geen piekdata</AlertTitle>
      <AlertDescription>Je meter geeft (nog) geen maandpiek door. Dit is enkel beschikbaar op Belgische digitale meters.</AlertDescription>
    </Alert>

    <div class="grid grid-cols-2 gap-3 sm:gap-6 xl:grid-cols-4">
      <StatCard :icon="TimerIcon" title="Huidig kwartier" :value="kw(live.m?.average_power_15m_w)" unit="kW" :sub="`Nog ${minutesLeft} min in dit kwartier`" />
      <StatCard :icon="GaugeIcon" title="Maandpiek" :value="kw(p?.currentMonthPeakW)" unit="kW" :loading="peaks.loading.value && !p" :sub="meterTime(p?.currentMonthPeakTs, 'd MMM HH:mm')" />
      <StatCard :icon="CalendarClockIcon" title="12-maandengemiddelde" :value="isNum(p?.rolling12mAvgKw) ? num(p!.rolling12mAvgKw!, 2, 2) : '–'" unit="kW" :loading="peaks.loading.value && !p" :sub="`${p?.months.slice(-12).length ?? 0} maand(en) data`" />
      <StatCard :icon="EuroIcon" title="Geschatte jaarkost" :value="money(p?.estimatedYearCost, s.currency)" :loading="peaks.loading.value && !p" :sub="`${money(s.capacityPricePerKwYear, s.currency)} per kW/jaar`" />
    </div>

    <Alert v-if="headroom != null && headroom < 0" variant="destructive">
      <AlertTitle>Je zit boven je maandpiek</AlertTitle>
      <AlertDescription>Als het verbruik zo blijft tot het einde van dit kwartier, stijgt je maandpiek.</AlertDescription>
    </Alert>

    <div class="grid gap-6 lg:grid-cols-2">
      <ChartCard title="Maandpieken" description="Hoogste kwartiergemiddelde per maand" :loading="peaks.loading.value && !p" :empty="!p?.months.length" height="300px">
        <EChart :option="peaksChart" aria-label="Staafdiagram van de maandpieken" />
      </ChartCard>
      <ChartCard title="Kwartiergemiddelde vandaag" description="Lopend gemiddelde van het huidige kwartier" :loading="peaks.loading.value && !p" :empty="!p?.today15m.some((x) => x.avg15m != null)" height="300px">
        <EChart :option="quarterChart" aria-label="Lijngrafiek van het kwartiergemiddelde vandaag" />
      </ChartCard>
    </div>

    <Card>
      <CardHeader><CardTitle class="text-base font-semibold">Historiek maandpieken</CardTitle></CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Maand</TableHead>
              <TableHead class="text-right">Piek</TableHead>
              <TableHead class="text-right">Telt mee als</TableHead>
              <TableHead class="text-right">Tijdstip</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow v-for="m in [...(p?.months ?? [])].reverse()" :key="m.month">
              <TableCell class="capitalize">{{ monthLabel(m.month, 'MMMM yyyy') }}</TableCell>
              <TableCell class="text-right tabular">{{ kw(m.peak_w) }} kW</TableCell>
              <TableCell class="text-right tabular">{{ num(Math.max(2.5, (m.peak_w ?? 0) / 1000), 2, 2) }} kW</TableCell>
              <TableCell class="text-muted-foreground text-right">{{ meterTime(m.peak_ts, 'EEE d MMM HH:mm') }}</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  </div>
</template>
