import { computed } from 'vue'
import { useTheme } from './useTheme'

/**
 * Grafiekkleuren per thema. Gevalideerd categorisch palet (vaste volgorde, nooit cyclisch):
 * 1 blauw · 2 oranje · 3 aqua · 4 geel · 5 magenta. Donkere stappen zijn apart gekozen.
 */
const LIGHT = {
  series: ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4'],
  injection: '#1baf7a',
  surface: '#ffffff',
  text: '#0b0b0b',
  textSecondary: '#52514e',
  muted: '#898781',
  grid: '#e1e0d9',
  axis: '#c3c2b7',
  tooltipBg: '#ffffff',
  tooltipBorder: 'rgba(11,11,11,0.10)',
  critical: '#d03b3b',
  warning: '#fab219',
}
const DARK: typeof LIGHT = {
  series: ['#3987e5', '#d95926', '#199e70', '#c98500', '#d55181'],
  injection: '#199e70',
  surface: '#171717',
  text: '#f0efec',
  textSecondary: '#c3c2b7',
  muted: '#898781',
  grid: '#2c2c2a',
  axis: '#383835',
  tooltipBg: '#232323',
  tooltipBorder: 'rgba(255,255,255,0.10)',
  critical: '#d03b3b',
  warning: '#fab219',
}

/** Vaste kleur per entiteit, overal in de app hetzelfde. */
export const SERIES = {
  import: 0,
  export: 1,
  importT2: 2,
  l1: 0,
  l2: 1,
  l3: 2,
  single: 0,
} as const

export type ChartColors = typeof LIGHT

export function useChartTheme() {
  const { isDark } = useTheme()
  const colors = computed<ChartColors>(() => (isDark.value ? DARK : LIGHT))

  /** Basisopties: recessieve assen/raster, crosshair-tooltip, systeemlettertype. */
  const base = computed(() => {
    const c = colors.value
    return {
      backgroundColor: 'transparent',
      animationDuration: 300,
      textStyle: { fontFamily: 'Geist Variable, system-ui, sans-serif', color: c.textSecondary },
      grid: { left: 8, right: 12, top: 36, bottom: 8, containLabel: true },
      tooltip: {
        trigger: 'axis' as const,
        backgroundColor: c.tooltipBg,
        borderColor: c.tooltipBorder,
        borderWidth: 1,
        padding: [8, 10],
        textStyle: { color: c.text, fontSize: 12 },
        extraCssText: 'box-shadow: 0 4px 16px rgba(0,0,0,.12); border-radius: 8px;',
        axisPointer: { type: 'line' as const, lineStyle: { color: c.muted, width: 1, type: 'dashed' as const } },
      },
      legend: {
        top: 0,
        left: 0,
        icon: 'roundRect',
        itemWidth: 10,
        itemHeight: 10,
        itemGap: 14,
        textStyle: { color: c.textSecondary, fontSize: 12 },
      },
    }
  })

  const axis = computed(() => {
    const c = colors.value
    return {
      axisLine: { lineStyle: { color: c.axis } },
      axisTick: { show: false },
      axisLabel: { color: c.muted, fontSize: 11, hideOverlap: true },
      splitLine: { lineStyle: { color: c.grid, width: 1 } },
    }
  })

  return { colors, base, axis, isDark }
}
