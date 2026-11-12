import { useIntervalFn } from '@vueuse/core'
import { onMounted, ref, shallowRef, watch, type WatchSource } from 'vue'
import { get } from '@/lib/api'

/**
 * Haalt een API-resource op en ververst automatisch bij wijziging van `deps`
 * en (optioneel) periodiek.
 */
export function useApi<T>(
  path: () => string | null,
  opts: { deps?: WatchSource[]; refreshMs?: number } = {},
) {
  const data = shallowRef<T | null>(null)
  const loading = ref(true)
  const error = ref<string | null>(null)
  let seq = 0

  async function refresh(silent = false) {
    const p = path()
    if (!p) return
    const id = ++seq
    if (!silent) loading.value = true
    try {
      const res = await get<T>(p)
      if (id === seq) {
        data.value = res
        error.value = null
      }
    } catch (e) {
      if (id === seq) error.value = (e as Error).message
    } finally {
      if (id === seq) loading.value = false
    }
  }

  onMounted(() => refresh())
  if (opts.deps?.length) watch(opts.deps, () => refresh())
  if (opts.refreshMs) useIntervalFn(() => refresh(true), opts.refreshMs)

  return { data, loading, error, refresh }
}
