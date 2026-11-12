import { useDocumentVisibility, useIntervalFn } from '@vueuse/core'
import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import type { LiveResponse, PowerResponse } from '../../shared/types'
import { get, qs } from '@/lib/api'

export interface LivePoint {
  ts: number
  power: number
  l1: number | null
  l2: number | null
  l3: number | null
}

const POLL_MS = 5000
const HISTORY_S = 60 * 60

/** Live-data van de P1-meter (via de agent). Pollt enkel als het tabblad zichtbaar is. */
export const useLiveStore = defineStore('live', () => {
  const data = ref<LiveResponse | null>(null)
  const error = ref<string | null>(null)
  const loading = ref(false)
  const history = ref<LivePoint[]>([])
  let subscribers = 0
  let prefilled = false

  const m = computed(() => data.value?.measurement ?? null)
  const online = computed(() => data.value?.agentOnline ?? false)

  async function refresh() {
    loading.value = true
    try {
      const res = await get<LiveResponse>('/live')
      error.value = null
      const changed = res.updatedAt !== data.value?.updatedAt
      data.value = res
      if (changed && res.measurement && typeof res.measurement.power_w === 'number' && res.updatedAt) {
        const last = history.value[history.value.length - 1]
        if (!last || res.updatedAt > last.ts) {
          history.value.push({
            ts: res.updatedAt,
            power: res.measurement.power_w,
            l1: res.measurement.power_l1_w ?? null,
            l2: res.measurement.power_l2_w ?? null,
            l3: res.measurement.power_l3_w ?? null,
          })
          const cutoff = Date.now() / 1000 - HISTORY_S
          while (history.value.length && history.value[0].ts < cutoff) history.value.shift()
        }
      }
    } catch (e) {
      error.value = (e as Error).message
    } finally {
      loading.value = false
    }
  }

  /** Vult het live-venster vooraf met minuutdata van het afgelopen uur. */
  async function prefill() {
    if (prefilled) return
    prefilled = true
    const now = Math.floor(Date.now() / 1000)
    try {
      const res = await get<PowerResponse>(`/power${qs({ from: now - HISTORY_S, to: now })}`)
      const pts: LivePoint[] = res.points
        .filter((p) => p.power_avg != null)
        .map((p) => ({ ts: p.ts + 30, power: p.power_avg!, l1: p.power_l1, l2: p.power_l2, l3: p.power_l3 }))
      const firstLive = history.value[0]?.ts ?? Infinity
      history.value = [...pts.filter((p) => p.ts < firstLive), ...history.value]
    } catch {
      prefilled = false
    }
  }

  const visibility = useDocumentVisibility()
  const { pause, resume } = useIntervalFn(refresh, POLL_MS, { immediate: false })

  function subscribe() {
    subscribers++
    if (subscribers === 1) {
      refresh()
      resume()
    }
    return () => {
      subscribers = Math.max(0, subscribers - 1)
      if (subscribers === 0) pause()
    }
  }

  watch(visibility, (v) => {
    if (subscribers === 0) return
    if (v === 'visible') {
      refresh()
      resume()
    } else pause()
  })

  return { data, m, online, error, loading, history, refresh, prefill, subscribe }
})
