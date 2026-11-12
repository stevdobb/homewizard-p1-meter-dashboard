<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { ArrowDownToLineIcon, ArrowUpFromLineIcon, DownloadIcon, EuroIcon, ScaleIcon } from '@lucide/vue'
import type { EnergyResponse, PowerResponse } from '../../shared/types'
import ChartCard from '@/components/ChartCard.vue'
import EChart from '@/components/EChart.vue'
import PageHeader from '@/components/PageHeader.vue'
import PeriodNav from '@/components/PeriodNav.vue'
import StatCard from '@/components/StatCard.vue'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useApi } from '@/composables/useApi'
import { useChartTheme } from '@/composables/useChartTheme'
import { usePeriod } from '@/composables/usePeriod'
import { qs } from '@/lib/api'
import { bucketLabel, energyOption, powerOption, singleBarOption } from '@/lib/charts'
import { money, num, power } from '@/lib/format'
import { useSettingsStore } from '@/stores/settings'

const settingsStore = useSettingsStore()
const s = computed(() => settingsStore.settings)
onMounted(() => settingsStore.load().catch(() => {}))

const { colors, base, axis } = useChartTheme()
const ctx = computed(() => ({ c: colors.value, base: base.value, axis: axis.value }))

const { mode, range, label, isCurrent, shift, today, bucket } = usePeriod('month')
const view = ref<'chart' | 'table'>('chart')

const energy = useApi<EnergyResponse>(
  () => `/energy${qs({ period: bucket.value, from: range.value.from, to: range.value.to })}`,
  { deps: [range, bucket], refreshMs: 120_000 },
)
const powerData = useApi<PowerResponse>(
  () => (mode.value === 'day' ? `/power${qs({ from: range.value.from, to: range.value.to })}` : null),
  { deps: [range, mode] },
)

const buckets = computed(() => energy.data.value?.buckets ?? [])
const totals = computed(() => energy.data.value?.totals)
const hasData = computed(() => buckets.value.some((b) => b.import_kwh != null || b.export_kwh != null))
const net = computed(() => (totals.value?.import_kwh == null ? null : (totals.value.import_kwh ?? 0) - (totals.value.export_kwh ?? 0)))
const selfShare = computed(() => {
  // Aandeel van de injectie t.o.v. de afname (ruwe indicatie zonder productiemeting)
  const t = totals.value
  if (!t?.import_kwh || t.export_kwh == null) return null
  return (t.export_kwh / t.import_kwh) * 100
})

const energyChart = computed(() => energyOption(ctx.value, buckets.value, bucket.value, s.value))
const costChart = computed(() => singleBarOption(ctx.value, buckets.value, bucket.value, 'cost', { name: 'Kosten', unit: '€', decimals: 2 }))
const peakChart = computed(() => singleBarOption(ctx.value, buckets.value, bucket.value, 'power_max', { name: 'Piekvermogen', unit: 'W', decimals: 0 }))
const dayPowerChart = computed(() =>
  powerOption(ctx.value, (powerData.data.value?.points ?? []).map((p) => ({ ts: p.ts + 30, value: p.power_avg, min: p.power_min, max: p.power_max })), { zoom: true }),
)

function exportCsv() {
  window.location.href = `/api/export${qs({ type: 'energy', period: bucket.value, from: range.value.from, to: range.value.to })}`
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <PageHeader title="Elektriciteit" description="Afname en injectie per uur, dag of maand.">
      <Button variant="outline" size="sm" @click="exportCsv"><DownloadIcon /> CSV</Button>
    </PageHeader>

    <PeriodNav v-model:mode="mode" :label="label" :is-current="isCurrent" @shift="shift" @today="today" />

    <div class="grid grid-cols-2 gap-3 sm:gap-6 xl:grid-cols-4">
      <StatCard
        :icon="ArrowDownToLineIcon"
        title="Afname"
        :value="num(totals?.import_kwh, 2, 2)"
        unit="kWh"
        :loading="energy.loading.value"
        :sub="totals?.import_t1 != null ? `${s.tariff1Label} ${num(totals.import_t1, 1, 1)} · ${s.tariff2Label} ${num(totals.import_t2, 1, 1)}` : undefined"
      />
      <StatCard
        :icon="ArrowUpFromLineIcon"
        title="Injectie"
        :value="num(totals?.export_kwh, 2, 2)"
        unit="kWh"
        :loading="energy.loading.value"
        :sub="selfShare != null ? `${num(selfShare, 0)}% van de afname` : undefined"
      />
      <StatCard :icon="ScaleIcon" title="Netto" :value="num(net, 2, 2)" unit="kWh" :loading="energy.loading.value" sub="Afname − injectie" />
      <StatCard :icon="EuroIcon" title="Kosten" :value="money(totals?.cost, s.currency)" :loading="energy.loading.value" sub="Incl. gas en water" />
    </div>

    <Card>
      <CardHeader>
        <CardTitle class="text-base font-semibold">Energie per {{ bucket === 'hour' ? 'uur' : bucket === 'day' ? 'dag' : 'maand' }}</CardTitle>
        <CardAction>
          <Tabs v-model="view">
            <TabsList>
              <TabsTrigger value="chart">Grafiek</TabsTrigger>
              <TabsTrigger value="table">Tabel</TabsTrigger>
            </TabsList>
          </Tabs>
        </CardAction>
      </CardHeader>
      <CardContent>
        <div v-if="view === 'chart'" class="h-[340px]">
          <div v-if="!energy.loading.value && !hasData" class="text-muted-foreground flex h-full items-center justify-center rounded-lg border border-dashed text-sm">
            Nog geen data voor deze periode.
          </div>
          <EChart v-else :option="energyChart" aria-label="Staafdiagram afname en injectie" />
        </div>
        <div v-else class="max-h-[480px] overflow-auto">
          <Table>
            <TableHeader class="bg-card sticky top-0">
              <TableRow>
                <TableHead>Periode</TableHead>
                <TableHead class="text-right">{{ s.tariff1Label }}</TableHead>
                <TableHead class="text-right">{{ s.tariff2Label }}</TableHead>
                <TableHead class="text-right">Afname</TableHead>
                <TableHead class="text-right">Injectie</TableHead>
                <TableHead class="text-right">Piek</TableHead>
                <TableHead class="text-right">Kosten</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow v-for="b in buckets" :key="b.key">
                <TableCell class="whitespace-nowrap capitalize">{{ bucketLabel(b, bucket, true) }}</TableCell>
                <TableCell class="text-right tabular">{{ num(b.import_t1, 2, 2) }}</TableCell>
                <TableCell class="text-right tabular">{{ num(b.import_t2, 2, 2) }}</TableCell>
                <TableCell class="text-right font-medium tabular">{{ num(b.import_kwh, 2, 2) }}</TableCell>
                <TableCell class="text-right tabular">{{ num(b.export_kwh, 2, 2) }}</TableCell>
                <TableCell class="text-right tabular">{{ power(b.power_max) }}</TableCell>
                <TableCell class="text-right tabular">{{ money(b.cost, s.currency) }}</TableCell>
              </TableRow>
            </TableBody>
            <TableFooter>
              <TableRow>
                <TableCell>Totaal</TableCell>
                <TableCell class="text-right tabular">{{ num(totals?.import_t1, 2, 2) }}</TableCell>
                <TableCell class="text-right tabular">{{ num(totals?.import_t2, 2, 2) }}</TableCell>
                <TableCell class="text-right tabular">{{ num(totals?.import_kwh, 2, 2) }}</TableCell>
                <TableCell class="text-right tabular">{{ num(totals?.export_kwh, 2, 2) }}</TableCell>
                <TableCell />
                <TableCell class="text-right tabular">{{ money(totals?.cost, s.currency) }}</TableCell>
              </TableRow>
            </TableFooter>
          </Table>
        </div>
      </CardContent>
    </Card>

    <ChartCard
      v-if="mode === 'day'"
      title="Vermogen gedurende de dag"
      description="Minuutgemiddelden · zoom met scroll of de schuifbalk"
      :loading="powerData.loading.value"
      :empty="!powerData.data.value?.points.length"
      height="320px"
    >
      <EChart :option="dayPowerChart" aria-label="Lijngrafiek van het vermogen gedurende de dag" />
    </ChartCard>

    <div class="grid gap-6 lg:grid-cols-2">
      <ChartCard title="Kosten" description="Elektriciteit (afname − injectie) + gas + water" :loading="energy.loading.value" :empty="!hasData" height="240px">
        <EChart :option="costChart" aria-label="Staafdiagram van de kosten" />
      </ChartCard>
      <ChartCard title="Piekvermogen" description="Hoogste minuutgemiddelde per periode" :loading="energy.loading.value" :empty="!hasData" height="240px">
        <EChart :option="peakChart" aria-label="Staafdiagram van het piekvermogen" />
      </ChartCard>
    </div>
  </div>
</template>
