import { format } from 'date-fns'
import type { EChartsCoreOption } from 'echarts/core'
import type { EnergyBucket, MonthPeak, PowerPoint, Settings } from '../../shared/types'
import type { ChartColors } from '@/composables/useChartTheme'
import { dayLabel, isNum, monthLabel, nlBE, num } from './format'

type Base = Record<string, unknown>
type Axis = Record<string, unknown>

export interface ChartCtx {
  c: ChartColors
  base: Base
  axis: Axis
}

const tooltipRow = (color: string, label: string, value: string) =>
  `<div style="display:flex;align-items:center;gap:8px;justify-content:space-between;min-width:170px">` +
  `<span style="display:inline-flex;align-items:center;gap:6px"><span style="width:8px;height:8px;border-radius:2px;background:${color}"></span>${label}</span>` +
  `<b style="font-variant-numeric:tabular-nums;font-weight:600">${value}</b></div>`

const tooltipTitle = (t: string) => `<div style="margin-bottom:6px;font-weight:600">${t}</div>`

export function bucketLabel(b: Pick<EnergyBucket, 'key' | 'ts'>, period: 'hour' | 'day' | 'month', long = false): string {
  if (period === 'hour') return format(new Date(b.ts * 1000), long ? 'EEE d MMM HH:00' : 'HH:00', { locale: nlBE })
  if (period === 'day') return dayLabel(b.key, long ? 'EEEE d MMMM yyyy' : 'd MMM')
  return monthLabel(b.key, long ? 'MMMM yyyy' : 'MMM')
}

const kWhFmt = (v: number) => `${num(v, 1)}`

// ---------------- Vermogen (tijdreeks) ----------------

export function powerOption(
  ctx: ChartCtx,
  points: { ts: number; value: number | null; min?: number | null; max?: number | null }[],
  opts: { zoom?: boolean; area?: boolean; timeFormat?: string } = {},
): EChartsCoreOption {
  const { c, base, axis } = ctx
  const importData = points.map((p) => [p.ts * 1000, p.value != null && p.value >= 0 ? p.value : null])
  const exportData = points.map((p) => [p.ts * 1000, p.value != null && p.value < 0 ? p.value : null])
  return {
    ...base,
    grid: { ...(base.grid as object), top: 30, bottom: opts.zoom ? 44 : 8 },
    legend: { ...(base.legend as object), data: ['Afname', 'Injectie'] },
    tooltip: {
      ...(base.tooltip as object),
      formatter: (params: { data: [number, number | null] }[]) => {
        const p = params.find((point) => Array.isArray(point.data) && typeof point.data[0] === 'number')
        if (!p) return ''
        const [ts] = p.data
        const pt = points.find((x) => x.ts * 1000 === ts)
        let html = tooltipTitle(format(new Date(ts), 'EEE d MMM HH:mm', { locale: nlBE }))
        if (pt && isNum(pt.value)) {
          const exporting = pt.value < 0
          html += tooltipRow(exporting ? c.injection : c.series[0], exporting ? 'Injectie' : 'Afname', `${num(Math.abs(pt.value), 0)} W`)
        }
        if (pt && isNum(pt.min) && isNum(pt.max)) html += `<div style="color:${c.muted};margin-top:4px">min ${num(pt.min)} W · max ${num(pt.max)} W</div>`
        return html
      },
    },
    xAxis: {
      type: 'time',
      ...axis,
      splitLine: { show: false },
      axisLabel: {
        ...(axis.axisLabel as object),
        formatter: (v: number) => format(new Date(v), opts.timeFormat ?? 'HH:mm', { locale: nlBE }),
      },
    },
    yAxis: {
      type: 'value',
      ...axis,
      axisLabel: { ...(axis.axisLabel as object), formatter: (v: number) => (Math.abs(v) >= 1000 ? `${num(v / 1000, 1)} kW` : `${v} W`) },
    },
    series: [
      {
        type: 'line',
        name: 'Afname',
        data: importData,
        showSymbol: false,
        symbolSize: 8,
        connectNulls: false,
        sampling: 'lttb',
        lineStyle: { width: 2, color: c.series[0] },
        itemStyle: { color: c.series[0] },
        areaStyle: opts.area === false ? undefined : { color: c.series[0], opacity: 0.08 },
        markLine: {
          silent: true,
          symbol: 'none',
          label: { show: false },
          lineStyle: { color: c.axis, width: 1, type: 'solid' },
          data: [{ yAxis: 0 }],
        },
      },
      {
        type: 'line',
        name: 'Injectie',
        data: exportData,
        showSymbol: false,
        symbolSize: 8,
        connectNulls: false,
        sampling: 'lttb',
        lineStyle: { width: 2, color: c.injection },
        itemStyle: { color: c.injection },
        areaStyle: opts.area === false ? undefined : { color: c.injection, opacity: 0.08 },
      },
    ],
    dataZoom: opts.zoom
      ? [
          { type: 'inside', filterMode: 'none' },
          {
            type: 'slider',
            height: 22,
            bottom: 6,
            borderColor: c.grid,
            fillerColor: 'rgba(128,128,128,0.12)',
            handleStyle: { color: c.surface, borderColor: c.muted },
            textStyle: { color: c.muted },
            dataBackground: { lineStyle: { color: c.muted, opacity: 0.4 }, areaStyle: { opacity: 0 } },
            labelFormatter: (v: number) => format(new Date(v), 'd MMM HH:mm', { locale: nlBE }),
          },
        ]
      : undefined,
  }
}

/** Meerdere lijnen (fasen) op één as. */
export function multiLineOption(
  ctx: ChartCtx,
  series: { name: string; color: string; data: [number, number | null][] }[],
  opts: { unit: string; decimals?: number; min?: number | 'dataMin'; max?: number | 'dataMax'; limits?: { value: number; label: string }[]; timeFormat?: string; zoom?: boolean },
): EChartsCoreOption {
  const { c, base, axis } = ctx
  const d = opts.decimals ?? 0
  return {
    ...base,
    grid: { ...(base.grid as object), bottom: opts.zoom ? 44 : 8 },
    legend: { ...(base.legend as object), data: series.map((s) => s.name) },
    tooltip: {
      ...(base.tooltip as object),
      formatter: (params: { seriesName: string; color: string; data: [number, number | null] }[]) => {
        if (!params.length) return ''
        let html = tooltipTitle(format(new Date(params[0].data[0]), 'EEE d MMM HH:mm', { locale: nlBE }))
        for (const p of params) if (isNum(p.data[1])) html += tooltipRow(p.color, p.seriesName, `${num(p.data[1], d, d)} ${opts.unit}`)
        return html
      },
    },
    xAxis: {
      type: 'time',
      ...axis,
      splitLine: { show: false },
      axisLabel: { ...(axis.axisLabel as object), formatter: (v: number) => format(new Date(v), opts.timeFormat ?? 'HH:mm', { locale: nlBE }) },
    },
    yAxis: {
      type: 'value',
      ...axis,
      scale: true,
      min: opts.min,
      max: opts.max,
      axisLabel: { ...(axis.axisLabel as object), formatter: (v: number) => `${num(v, d)} ${opts.unit}` },
    },
    series: series.map((s, i) => ({
      type: 'line',
      name: s.name,
      data: s.data,
      showSymbol: false,
      symbolSize: 8,
      sampling: 'lttb',
      lineStyle: { width: 2, color: s.color },
      itemStyle: { color: s.color },
      emphasis: { focus: 'series' },
      markLine:
        i === 0 && opts.limits?.length
          ? {
              silent: true,
              symbol: 'none',
              lineStyle: { color: c.muted, type: 'dashed', width: 1 },
              label: { color: c.muted, fontSize: 10, position: 'insideEndTop', formatter: (p: { name: string }) => p.name },
              data: opts.limits.map((l) => ({ yAxis: l.value, name: l.label })),
            }
          : undefined,
    })),
    dataZoom: opts.zoom ? [{ type: 'inside', filterMode: 'none' }, { type: 'slider', height: 22, bottom: 6, borderColor: c.grid, textStyle: { color: c.muted }, labelFormatter: (v: number) => format(new Date(v), 'd MMM HH:mm', { locale: nlBE }) }] : undefined,
  }
}

// ---------------- Energie (staafdiagram, afname boven / injectie onder nul) ----------------

export function energyOption(
  ctx: ChartCtx,
  buckets: EnergyBucket[],
  period: 'hour' | 'day' | 'month',
  settings: Pick<Settings, 'tariff1Label' | 'tariff2Label' | 'currency'>,
): EChartsCoreOption {
  const { c, base, axis } = ctx
  const hasSplit = buckets.some((b) => b.import_t1 != null || b.import_t2 != null)
  const cats = buckets.map((b) => bucketLabel(b, period))
  const t1Name = `Afname ${settings.tariff1Label.toLowerCase()}`
  const t2Name = `Afname ${settings.tariff2Label.toLowerCase()}`
  const exportVals = buckets.map((b) => (b.export_kwh != null ? -b.export_kwh : null))
  const barCommon = { type: 'bar', barMaxWidth: 28, stack: 'energy', stackStrategy: 'samesign', emphasis: { focus: 'series' } }
  const series: Record<string, unknown>[] = hasSplit
    ? [
        {
          ...barCommon,
          name: t1Name,
          data: buckets.map((b) => b.import_t1),
          itemStyle: { color: c.series[0], borderColor: c.surface, borderWidth: 1, borderRadius: 0 },
        },
        {
          ...barCommon,
          name: t2Name,
          data: buckets.map((b) => b.import_t2),
          itemStyle: { color: c.series[2], borderColor: c.surface, borderWidth: 1, borderRadius: [4, 4, 0, 0] },
        },
      ]
    : [{ ...barCommon, name: 'Afname', data: buckets.map((b) => b.import_kwh), itemStyle: { color: c.series[0], borderRadius: [4, 4, 0, 0] } }]
  series.push({
    ...barCommon,
    name: 'Injectie',
    data: exportVals,
    itemStyle: { color: c.injection, borderColor: c.surface, borderWidth: 0, borderRadius: [0, 0, 4, 4] },
  })

  return {
    ...base,
    legend: { ...(base.legend as object), data: series.map((s) => s.name) },
    tooltip: {
      ...(base.tooltip as object),
      axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(128,128,128,0.08)' } },
      formatter: (params: { dataIndex: number }[]) => {
        const i = params[0]?.dataIndex
        const b = buckets[i]
        if (!b) return ''
        let html = tooltipTitle(bucketLabel(b, period, true))
        if (hasSplit) {
          html += tooltipRow(c.series[0], t1Name, `${num(b.import_t1, 2, 2)} kWh`)
          html += tooltipRow(c.series[2], t2Name, `${num(b.import_t2, 2, 2)} kWh`)
        } else html += tooltipRow(c.series[0], 'Afname', `${num(b.import_kwh, 2, 2)} kWh`)
        html += tooltipRow(c.injection, 'Injectie', `${num(b.export_kwh, 2, 2)} kWh`)
        if (b.import_kwh != null || b.export_kwh != null) {
          html += `<div style="border-top:1px solid ${c.grid};margin-top:6px;padding-top:6px">`
          html += tooltipRow('transparent', 'Netto', `${num((b.import_kwh ?? 0) - (b.export_kwh ?? 0), 2, 2)} kWh`)
          if (b.cost != null) html += tooltipRow('transparent', 'Kost (incl. gas/water)', new Intl.NumberFormat('nl-BE', { style: 'currency', currency: settings.currency }).format(b.cost))
          html += '</div>'
        }
        return html
      },
    },
    xAxis: { type: 'category', data: cats, ...axis, splitLine: { show: false }, axisLabel: { ...(axis.axisLabel as object), interval: 'auto' } },
    yAxis: {
      type: 'value',
      ...axis,
      axisLabel: { ...(axis.axisLabel as object), formatter: (v: number) => `${kWhFmt(v)} kWh` },
    },
    series,
  }
}

/** Eén grootheid als staafjes (gas, water, kosten). */
export function singleBarOption(
  ctx: ChartCtx,
  buckets: EnergyBucket[],
  period: 'hour' | 'day' | 'month',
  field: keyof EnergyBucket,
  opts: { name: string; unit: string; decimals?: number; color?: string },
): EChartsCoreOption {
  const { c, base, axis } = ctx
  const color = opts.color ?? c.series[0]
  const d = opts.decimals ?? 2
  return {
    ...base,
    grid: { ...(base.grid as object), top: 16 },
    legend: { show: false },
    tooltip: {
      ...(base.tooltip as object),
      axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(128,128,128,0.08)' } },
      formatter: (params: { dataIndex: number; data: number | null }[]) => {
        const p = params[0]
        if (!p) return ''
        return tooltipTitle(bucketLabel(buckets[p.dataIndex], period, true)) + tooltipRow(color, opts.name, `${num(p.data, d, d)} ${opts.unit}`)
      },
    },
    xAxis: { type: 'category', data: buckets.map((b) => bucketLabel(b, period)), ...axis, splitLine: { show: false } },
    yAxis: { type: 'value', ...axis, axisLabel: { ...(axis.axisLabel as object), formatter: (v: number) => `${num(v, d > 2 ? 2 : d)} ${opts.unit}` } },
    series: [
      {
        type: 'bar',
        name: opts.name,
        barMaxWidth: 28,
        data: buckets.map((b) => b[field] as number | null),
        itemStyle: { color, borderRadius: [4, 4, 0, 0] },
      },
    ],
  }
}

// ---------------- Capaciteitstarief ----------------

export function peaksOption(ctx: ChartCtx, months: MonthPeak[], rollingKw: number | null): EChartsCoreOption {
  const { c, base, axis } = ctx
  return {
    ...base,
    grid: { ...(base.grid as object), top: 24 },
    legend: { show: false },
    tooltip: {
      ...(base.tooltip as object),
      axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(128,128,128,0.08)' } },
      formatter: (params: { dataIndex: number }[]) => {
        const m = months[params[0]?.dataIndex]
        if (!m) return ''
        let html = tooltipTitle(monthLabel(m.month, 'MMMM yyyy'))
        html += tooltipRow(c.series[0], 'Maandpiek', `${num((m.peak_w ?? 0) / 1000, 2, 2)} kW`)
        if (m.peak_ts) html += `<div style="color:${c.muted};margin-top:4px">${m.peak_ts.replace('T', ' ').slice(0, 16)}</div>`
        if ((m.peak_w ?? 0) < 2500) html += `<div style="color:${c.muted}">Telt als minimum 2,5 kW</div>`
        return html
      },
    },
    xAxis: { type: 'category', data: months.map((m) => monthLabel(m.month, 'MMM yy')), ...axis, splitLine: { show: false } },
    yAxis: { type: 'value', ...axis, axisLabel: { ...(axis.axisLabel as object), formatter: (v: number) => `${num(v, 1)} kW` } },
    series: [
      {
        type: 'bar',
        name: 'Maandpiek',
        barMaxWidth: 32,
        data: months.map((m) => (m.peak_w == null ? null : Math.round(m.peak_w) / 1000)),
        itemStyle: { color: c.series[0], borderRadius: [4, 4, 0, 0] },
        markLine: {
          silent: true,
          symbol: 'none',
          lineStyle: { color: c.muted, type: 'dashed', width: 1 },
          label: { color: c.textSecondary, fontSize: 11, position: 'insideStartTop', formatter: (p: { name: string }) => p.name },
          data: [
            { yAxis: 2.5, name: 'Minimum 2,5 kW', label: { position: 'insideStartBottom' } },
            ...(rollingKw != null ? [{ yAxis: rollingKw, name: `12-mnd gemiddelde ${num(rollingKw, 2, 2)} kW`, lineStyle: { color: c.text, type: 'solid', width: 1 } }] : []),
          ],
        },
      },
    ],
  }
}

export function quarterOption(ctx: ChartCtx, points: { ts: number; avg15m: number | null }[], monthPeakW: number | null): EChartsCoreOption {
  const { c, base, axis } = ctx
  const data = points.map((p) => [p.ts * 1000, p.avg15m == null ? null : p.avg15m / 1000])
  return {
    ...base,
    grid: { ...(base.grid as object), top: 24 },
    legend: { show: false },
    tooltip: {
      ...(base.tooltip as object),
      formatter: (params: { data: [number, number | null] }[]) => {
        const p = params[0]
        if (!p) return ''
        return tooltipTitle(format(new Date(p.data[0]), 'HH:mm', { locale: nlBE })) + tooltipRow(c.series[0], 'Kwartiergemiddelde', `${num(p.data[1], 2, 2)} kW`)
      },
    },
    xAxis: { type: 'time', ...axis, splitLine: { show: false }, axisLabel: { ...(axis.axisLabel as object), formatter: (v: number) => format(new Date(v), 'HH:mm') } },
    yAxis: { type: 'value', ...axis, axisLabel: { ...(axis.axisLabel as object), formatter: (v: number) => `${num(v, 1)} kW` } },
    series: [
      {
        type: 'line',
        name: 'Kwartiergemiddelde',
        data,
        showSymbol: false,
        step: false,
        lineStyle: { width: 2, color: c.series[0] },
        itemStyle: { color: c.series[0] },
        areaStyle: { color: c.series[0], opacity: 0.08 },
        markLine:
          monthPeakW != null
            ? {
                silent: true,
                symbol: 'none',
                lineStyle: { color: c.text, width: 1 },
                label: { color: c.textSecondary, fontSize: 11, position: 'insideEndTop', formatter: `Maandpiek ${num(monthPeakW / 1000, 2, 2)} kW` },
                data: [{ yAxis: monthPeakW / 1000 }],
              }
            : undefined,
      },
    ],
  }
}

// ---------------- Helpers voor fasereeksen ----------------

export function phaseSeries(
  points: PowerPoint[],
  keys: [keyof PowerPoint, keyof PowerPoint, keyof PowerPoint],
  colors: string[],
  offsetS = 0,
  phases: number[] = [1, 2, 3],
): { name: string; color: string; data: [number, number | null][] }[] {
  return keys
    .map((k, i) => ({
      name: `L${i + 1}`,
      color: colors[i],
      data: points.map((p) => [(p.ts + offsetS) * 1000, p[k] as number | null] as [number, number | null]),
    }))
    .filter((s, i) => phases.includes(i + 1) && s.data.some((d) => d[1] != null))
}
