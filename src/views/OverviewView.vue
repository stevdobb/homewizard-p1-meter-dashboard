<script setup lang="ts">
import { computed, onMounted } from 'vue'
import {
  ArrowDownToLineIcon,
  ArrowUpFromLineIcon,
  ChevronRightIcon,
  EuroIcon,
  FlameIcon,
} from '@lucide/vue'
import type { EnergyResponse, EventItem, OverviewResponse, PowerResponse } from '../../shared/types'
import ChartCard from '@/components/ChartCard.vue'
import EChart from '@/components/EChart.vue'
import EventList from '@/components/EventList.vue'
import LivePowerHero from '@/components/LivePowerHero.vue'
import PageHeader from '@/components/PageHeader.vue'
import PhaseBars from '@/components/PhaseBars.vue'
import StatCard from '@/components/StatCard.vue'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { useApi } from '@/composables/useApi'
import { useChartTheme } from '@/composables/useChartTheme'
import { qs } from '@/lib/api'
import { energyOption, powerOption } from '@/lib/charts'
import { isNum, kwh, m3, meterTime, money, num, pctChange } from '@/lib/format'
import { useLiveStore } from '@/stores/live'
import { useSettingsStore } from '@/stores/settings'

const live = useLiveStore()
const settingsStore = useSettingsStore()
const s = computed(() => settingsStore.settings)
const { colors, base, axis } = useChartTheme()
const ctx = computed(() => ({ c: colors.value, base: base.value, axis: axis.value }))

onMounted(() => settingsStore.load().catch(() => {}))

const startOfToday = () => {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return Math.floor(d.getTime() / 1000)
}

const overview = useApi<OverviewResponse>(() => '/overview', { refreshMs: 60_000 })
const today = useApi<PowerResponse>(() => `/power${qs({ from: startOfToday(), to: Math.floor(Date.now() / 1000) + 60 })}`, { refreshMs: 60_000 })
const week = useApi<EnergyResponse>(() => `/energy${qs({ period: 'day', from: startOfToday() - 6 * 86400 })}`, { refreshMs: 5 * 60_000 })
const events = useApi<{ events: EventItem[] }>(() => '/events?limit=6', { refreshMs: 60_000 })

const o = computed(() => overview.data.value)
const cap = computed(() => o.value?.capacity)

const powerChart = computed(() =>
  powerOption(
    ctx.value,
    (today.data.value?.points ?? []).map((p) => ({ ts: p.ts + 30, value: p.power_avg, min: p.power_min, max: p.power_max })),
  ),
)
const weekChart = computed(() => energyOption(ctx.value, week.data.value?.buckets ?? [], 'day', s.value))

const quarterPct = computed(() => {
  const cur = live.m?.average_power_15m_w ?? cap.value?.currentAvg15mW
  const peak = cap.value?.currentMonthPeakW
  if (!isNum(cur) || !isNum(peak) || peak <= 0) return 0
  return Math.min(100, (cur / Math.max(peak, 2500)) * 100)
})

const noData = computed(() => live.data && !live.data.updatedAt)
</script>

<template>
  <div class="flex flex-col gap-6">
    <PageHeader title="Overzicht" description="Je energieverbruik in één oogopslag." />

    <Alert v-if="noData">
      <AlertTitle>Nog geen data ontvangen</AlertTitle>
      <AlertDescription>
        Start de P1-agent op je thuisnetwerk zodat er metingen binnenkomen. Zie de README voor de installatiestappen.
      </AlertDescription>
    </Alert>

    <!-- Rij 1: live + KPI's vandaag -->
    <div class="grid gap-6 lg:grid-cols-3">
      <LivePowerHero class="lg:row-span-2" />
      <StatCard
        :icon="ArrowDownToLineIcon"
        title="Afname elektriciteit vandaag"
        tone="import"
        :value="num(o?.today.import_kwh, 2, 2)"
        unit="kWh"
        :loading="overview.loading.value && !o"
        :change="pctChange(o?.today.import_kwh, o?.yesterday.import_kwh)"
        change-label="t.o.v. gisteren (volledige dag)"
        increase-is-bad
        :sub="o?.today.import_t1 != null ? `${s.tariff1Label} ${num(o.today.import_t1, 2, 2)} · ${s.tariff2Label} ${num(o.today.import_t2, 2, 2)}` : undefined"
      />
      <StatCard
        :icon="ArrowUpFromLineIcon"
        title="Injectie elektriciteit vandaag"
        tone="export"
        :value="num(o?.today.export_kwh, 2, 2)"
        unit="kWh"
        :loading="overview.loading.value && !o"
        :sub="`Gisteren ${kwh(o?.yesterday.export_kwh)}`"
      />
      <StatCard
        :icon="FlameIcon"
        title="Gasverbruik vandaag"
        tone="gas"
        :value="num(o?.today.gas_m3, 3, 3)"
        unit="m³"
        :loading="overview.loading.value && !o"
        :sub="`Gisteren ${m3(o?.yesterday.gas_m3)}`"
      />
      <StatCard
        :icon="EuroIcon"
        title="Kosten vandaag"
        :value="money(o?.today.cost, s.currency)"
        :loading="overview.loading.value && !o"
        :sub="`Deze maand ${money(o?.month.cost, s.currency)}`"
      />
    </div>

    <!-- Rij 2: vermogen vandaag + capaciteit -->
    <div class="grid gap-6 lg:grid-cols-3">
      <ChartCard
        class="lg:col-span-2"
        title="Vermogen vandaag"
        description="Minuutgemiddelden · boven 0 = afname, onder 0 = injectie"
        :loading="today.loading.value && !today.data.value"
        :empty="!today.data.value?.points.length"
      >
        <EChart :option="powerChart" aria-label="Lijngrafiek van het netto vermogen vandaag" />
        <template #action>
          <Button variant="ghost" size="sm" as-child>
            <RouterLink to="/live">Live <ChevronRightIcon /></RouterLink>
          </Button>
        </template>
      </ChartCard>

      <Card>
        <CardHeader>
          <CardTitle class="text-base font-semibold">Capaciteitstarief</CardTitle>
          <CardAction>
            <Button variant="ghost" size="sm" as-child>
              <RouterLink to="/capaciteit">Details <ChevronRightIcon /></RouterLink>
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent class="flex flex-col gap-5">
          <div>
            <p class="text-muted-foreground text-sm">Maandpiek</p>
            <p class="text-3xl font-semibold tracking-tight">
              {{ isNum(cap?.currentMonthPeakW) ? num(cap!.currentMonthPeakW! / 1000, 2, 2) : '–' }}
              <span class="text-muted-foreground text-base font-normal">kW</span>
            </p>
            <p class="text-muted-foreground text-xs">{{ meterTime(cap?.currentMonthPeakTs, 'EEEE d MMM, HH:mm') }}</p>
          </div>
          <div class="flex flex-col gap-2">
            <div class="flex justify-between text-sm">
              <span class="text-muted-foreground">Huidig kwartier</span>
              <span class="font-medium tabular">{{ isNum(live.m?.average_power_15m_w) ? `${num(live.m!.average_power_15m_w! / 1000, 2, 2)} kW` : '–' }}</span>
            </div>
            <Progress :model-value="quarterPct" aria-label="Huidig kwartiergemiddelde t.o.v. maandpiek" />
            <p class="text-muted-foreground text-xs">t.o.v. de maandpiek (min. 2,5 kW)</p>
          </div>
          <div class="grid grid-cols-2 gap-3 border-t pt-4 text-sm">
            <div>
              <p class="text-muted-foreground">12-mnd gemiddelde</p>
              <p class="font-medium">{{ isNum(cap?.rolling12mAvgKw) ? `${num(cap!.rolling12mAvgKw!, 2, 2)} kW` : '–' }}</p>
            </div>
            <div>
              <p class="text-muted-foreground">Geschat per jaar</p>
              <p class="font-medium">{{ money(cap?.estimatedYearCost, s.currency) }}</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>

    <!-- Rij 3: afgelopen week + maandtotalen -->
    <div class="grid gap-6 lg:grid-cols-3">
      <ChartCard
        class="lg:col-span-2"
        title="Afgelopen 7 dagen"
        description="Afname per tarief en injectie per dag"
        :loading="week.loading.value && !week.data.value"
        :empty="!week.data.value?.buckets.some((b) => b.import_kwh != null || b.export_kwh != null)"
      >
        <EChart :option="weekChart" aria-label="Staafdiagram van afname en injectie per dag" />
        <template #action>
          <Button variant="ghost" size="sm" as-child>
            <RouterLink to="/verbruik">Historiek <ChevronRightIcon /></RouterLink>
          </Button>
        </template>
      </ChartCard>

      <Card>
        <CardHeader>
          <CardTitle class="text-base font-semibold">Deze maand</CardTitle>
        </CardHeader>
        <CardContent>
          <dl class="grid grid-cols-[1fr_auto_auto] items-baseline gap-x-4 gap-y-3 text-sm">
            <dt class="text-muted-foreground text-xs">&nbsp;</dt>
            <dd class="text-muted-foreground text-right text-xs">Nu</dd>
            <dd class="text-muted-foreground text-right text-xs">Vorige</dd>

            <dt>Afname</dt>
            <dd class="text-right font-medium tabular">{{ kwh(o?.month.import_kwh, 1) }}</dd>
            <dd class="text-muted-foreground text-right tabular">{{ kwh(o?.lastMonth.import_kwh, 1) }}</dd>

            <dt>Injectie</dt>
            <dd class="text-right font-medium tabular">{{ kwh(o?.month.export_kwh, 1) }}</dd>
            <dd class="text-muted-foreground text-right tabular">{{ kwh(o?.lastMonth.export_kwh, 1) }}</dd>

            <dt>Netto</dt>
            <dd class="text-right font-medium tabular">
              {{ o?.month.import_kwh != null ? kwh((o.month.import_kwh ?? 0) - (o.month.export_kwh ?? 0), 1) : '–' }}
            </dd>
            <dd class="text-muted-foreground text-right tabular">
              {{ o?.lastMonth.import_kwh != null ? kwh((o.lastMonth.import_kwh ?? 0) - (o.lastMonth.export_kwh ?? 0), 1) : '–' }}
            </dd>

            <dt>Gas</dt>
            <dd class="text-right font-medium tabular">{{ m3(o?.month.gas_m3, 1) }}</dd>
            <dd class="text-muted-foreground text-right tabular">{{ m3(o?.lastMonth.gas_m3, 1) }}</dd>

            <dt>Water</dt>
            <dd class="text-right font-medium tabular">{{ m3(o?.month.water_m3, 2) }}</dd>
            <dd class="text-muted-foreground text-right tabular">{{ m3(o?.lastMonth.water_m3, 2) }}</dd>

            <dt class="border-t pt-3 font-medium">Kosten</dt>
            <dd class="border-t pt-3 text-right font-semibold tabular">{{ money(o?.month.cost, s.currency) }}</dd>
            <dd class="text-muted-foreground border-t pt-3 text-right tabular">{{ money(o?.lastMonth.cost, s.currency) }}</dd>
          </dl>
          <p class="text-muted-foreground mt-4 text-xs">
            Dit jaar: {{ kwh(o?.year.import_kwh, 0) }} afname · {{ kwh(o?.year.export_kwh, 0) }} injectie · {{ money(o?.year.cost, s.currency) }}
          </p>
        </CardContent>
      </Card>
    </div>

    <!-- Rij 4: fasen + gebeurtenissen -->
    <div class="grid gap-6 lg:grid-cols-3">
      <Card>
        <CardHeader><CardTitle class="text-base font-semibold">Vermogen fase L3</CardTitle></CardHeader>
        <CardContent><PhaseBars :m="live.m" /></CardContent>
      </Card>
      <Card class="lg:col-span-2">
        <CardHeader>
          <CardTitle class="text-base font-semibold">Recente gebeurtenissen</CardTitle>
          <CardAction>
            <Button variant="ghost" size="sm" as-child>
              <RouterLink to="/netkwaliteit">Alles <ChevronRightIcon /></RouterLink>
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent><EventList :events="events.data.value?.events ?? []" compact /></CardContent>
      </Card>
    </div>
  </div>
</template>
