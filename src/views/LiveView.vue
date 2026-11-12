<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { ActivityIcon, AudioWaveformIcon, GaugeIcon, SigmaIcon } from '@lucide/vue'
import type { ExternalDevice, P1Measurement } from '../../shared/types'
import ChartCard from '@/components/ChartCard.vue'
import EChart from '@/components/EChart.vue'
import LivePowerHero from '@/components/LivePowerHero.vue'
import PageHeader from '@/components/PageHeader.vue'
import PhaseBars from '@/components/PhaseBars.vue'
import StatCard from '@/components/StatCard.vue'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useChartTheme } from '@/composables/useChartTheme'
import { multiLineOption, powerOption } from '@/lib/charts'
import { amp, hz, isNum, meterTime, num } from '@/lib/format'
import { useLiveStore } from '@/stores/live'
import { useSettingsStore } from '@/stores/settings'

const live = useLiveStore()
const settings = useSettingsStore()
const { colors, base, axis } = useChartTheme()
const ctx = computed(() => ({ c: colors.value, base: base.value, axis: axis.value }))

onMounted(() => {
  live.prefill()
  settings.load().catch(() => {})
})

const m = computed<P1Measurement | null>(() => live.m)

const liveChart = computed(() =>
  powerOption(ctx.value, live.history.map((p) => ({ ts: p.ts, value: p.power })), { timeFormat: 'HH:mm' }),
)
const phaseChart = computed(() => {
  const c = colors.value.series
  const series = (['l1', 'l2', 'l3'] as const)
    .map((k, i) => ({ name: `L${i + 1}`, color: c[i], data: live.history.map((p) => [p.ts * 1000, p[k]] as [number, number | null]) }))
    .filter((s) => s.data.some((d) => d[1] != null))
  return multiLineOption(ctx.value, series, { unit: 'W' })
})

const counters = computed(() => {
  const x = m.value
  if (!x) return []
  const s = settings.settings
  const rows: { label: string; imp?: number; exp?: number }[] = [
    { label: `Tarief 1 · ${s.tariff1Label}`, imp: x.energy_import_t1_kwh, exp: x.energy_export_t1_kwh },
    { label: `Tarief 2 · ${s.tariff2Label}`, imp: x.energy_import_t2_kwh, exp: x.energy_export_t2_kwh },
    { label: 'Tarief 3', imp: x.energy_import_t3_kwh, exp: x.energy_export_t3_kwh },
    { label: 'Tarief 4', imp: x.energy_import_t4_kwh, exp: x.energy_export_t4_kwh },
    { label: 'Totaal', imp: x.energy_import_kwh, exp: x.energy_export_kwh },
  ]
  return rows.filter((r) => isNum(r.imp) || isNum(r.exp))
})

const EXT_LABEL: Record<string, string> = {
  gas_meter: 'Gasmeter',
  water_meter: 'Watermeter',
  heat_meter: 'Warmtemeter',
  warm_water_meter: 'Warmwatermeter',
  inlet_heat_meter: 'Warmtemeter (inlaat)',
}
const externals = computed<ExternalDevice[]>(() => m.value?.external ?? [])
</script>

<template>
  <div class="flex flex-col gap-6">
    <PageHeader title="Live" description="Realtime metingen van je P1-meter. Wordt automatisch bijgewerkt.">
      <Badge v-if="live.data?.agent" variant="outline">
        Push elke {{ live.data.agent.pushIntervalS }} s · {{ live.data.agent.source }}
      </Badge>
    </PageHeader>

    <div class="grid gap-6 lg:grid-cols-3">
      <LivePowerHero />
      <ChartCard
        class="lg:col-span-2"
        title="Netto vermogen – laatste uur"
        description="Minuutdata, aangevuld met live-metingen zolang deze pagina open staat"
        :empty="live.history.length < 2"
        empty-text="Wachten op metingen…"
        height="260px"
      >
        <EChart :option="liveChart" aria-label="Live grafiek van het netto vermogen" />
      </ChartCard>
    </div>

    <div class="grid grid-cols-2 gap-3 sm:gap-6 xl:grid-cols-4">
      <StatCard :icon="AudioWaveformIcon" title="Netfrequentie" :value="isNum(m?.frequency_hz) ? num(m!.frequency_hz!, 3, 2) : '–'" unit="Hz" />
      <StatCard :icon="SigmaIcon" title="Totale stroom" :value="isNum(m?.current_a) ? num(m!.current_a!, 2, 2) : '–'" unit="A" sub="Som van alle fasen" />
      <StatCard
        :icon="GaugeIcon"
        title="Maandpiek"
        :value="isNum(m?.monthly_power_peak_w) ? num(m!.monthly_power_peak_w! / 1000, 2, 2) : '–'"
        unit="kW"
        :sub="meterTime(m?.monthly_power_peak_timestamp, 'd MMM HH:mm')"
      />
      <StatCard
        :icon="ActivityIcon"
        title="Spanning (1-fase)"
        :value="isNum(m?.voltage_v) ? num(m!.voltage_v!, 1, 1) : isNum(m?.voltage_l1_v) ? num(m!.voltage_l1_v!, 1, 1) : '–'"
        unit="V"
        :sub="`Meter: ${meterTime(m?.timestamp, 'HH:mm:ss')}`"
      />
    </div>

    <div class="grid gap-6 lg:grid-cols-3">
      <Card>
        <CardHeader>
          <CardTitle class="text-base font-semibold">Fasen</CardTitle>
          <CardDescription>Vermogen, spanning en stroom per fase</CardDescription>
        </CardHeader>
        <CardContent><PhaseBars :m="m" /></CardContent>
      </Card>
      <ChartCard class="lg:col-span-2" title="Vermogen per fase – laatste uur" :empty="live.history.length < 2" empty-text="Wachten op metingen…" height="260px">
        <EChart :option="phaseChart" aria-label="Lijngrafiek van het vermogen per fase" />
      </ChartCard>
    </div>

    <div class="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle class="text-base font-semibold">Meterstanden elektriciteit</CardTitle>
          <CardDescription>Cumulatieve tellers van de digitale meter</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Tarief</TableHead>
                <TableHead class="text-right">Afname</TableHead>
                <TableHead class="text-right">Injectie</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow v-for="r in counters" :key="r.label" :class="r.label === 'Totaal' ? 'font-semibold' : ''">
                <TableCell>
                  {{ r.label }}
                  <Badge v-if="m?.tariff && r.label.startsWith(`Tarief ${m.tariff}`)" class="ml-2" variant="secondary">actief</Badge>
                </TableCell>
                <TableCell class="text-right tabular">{{ isNum(r.imp) ? `${num(r.imp, 3, 3)} kWh` : '–' }}</TableCell>
                <TableCell class="text-right tabular">{{ isNum(r.exp) ? `${num(r.exp, 3, 3)} kWh` : '–' }}</TableCell>
              </TableRow>
              <TableRow v-if="!counters.length">
                <TableCell colspan="3" class="text-muted-foreground">Geen tellerstanden beschikbaar.</TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle class="text-base font-semibold">Gekoppelde meters</CardTitle>
          <CardDescription>Gas-, water- en warmtemeters via de P1-poort</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Meter</TableHead>
                <TableHead class="text-right">Stand</TableHead>
                <TableHead class="text-right">Gemeten</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow v-for="e in externals" :key="e.unique_id">
                <TableCell>
                  <p class="font-medium">{{ EXT_LABEL[e.type] ?? e.type }}</p>
                  <p class="text-muted-foreground max-w-48 truncate font-mono text-xs" :title="e.unique_id">{{ e.unique_id }}</p>
                </TableCell>
                <TableCell class="text-right tabular">{{ num(e.value, 3, 3) }} {{ e.unit === 'm3' ? 'm³' : e.unit }}</TableCell>
                <TableCell class="text-muted-foreground text-right">{{ meterTime(e.timestamp, 'd MMM HH:mm') }}</TableCell>
              </TableRow>
              <TableRow v-if="!externals.length">
                <TableCell colspan="3" class="text-muted-foreground">Geen gekoppelde meters gevonden.</TableCell>
              </TableRow>
            </TableBody>
          </Table>
          <div class="text-muted-foreground mt-4 grid grid-cols-2 gap-3 border-t pt-4 text-sm sm:grid-cols-3">
            <div><p>Stroom L1</p><p class="text-foreground font-medium tabular">{{ amp(m?.current_l1_a) }}</p></div>
            <div><p>Stroom L2</p><p class="text-foreground font-medium tabular">{{ amp(m?.current_l2_a) }}</p></div>
            <div><p>Stroom L3</p><p class="text-foreground font-medium tabular">{{ amp(m?.current_l3_a) }}</p></div>
            <div><p>Frequentie</p><p class="text-foreground font-medium tabular">{{ hz(m?.frequency_hz) }}</p></div>
            <div><p>DSMR-versie</p><p class="text-foreground font-medium">{{ m?.protocol_version ?? '–' }}</p></div>
            <div><p>Meter</p><p class="text-foreground truncate font-medium" :title="m?.meter_model">{{ m?.meter_model ?? '–' }}</p></div>
          </div>
        </CardContent>
      </Card>
    </div>
  </div>
</template>
