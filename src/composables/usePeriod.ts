import {
  addDays,
  addMonths,
  addYears,
  endOfDay,
  endOfMonth,
  endOfYear,
  format,
  isAfter,
  startOfDay,
  startOfMonth,
  startOfYear,
} from 'date-fns'
import { computed, ref } from 'vue'
import { nlBE } from '@/lib/format'

/** dag → per uur · maand → per dag · jaar → per maand */
export type PeriodMode = 'day' | 'month' | 'year'

export const BUCKET: Record<PeriodMode, 'hour' | 'day' | 'month'> = { day: 'hour', month: 'day', year: 'month' }

export function usePeriod(initial: PeriodMode = 'month') {
  const mode = ref<PeriodMode>(initial)
  const anchor = ref(new Date())

  const range = computed(() => {
    const a = anchor.value
    const [from, to] =
      mode.value === 'day'
        ? [startOfDay(a), endOfDay(a)]
        : mode.value === 'month'
          ? [startOfMonth(a), endOfMonth(a)]
          : [startOfYear(a), endOfYear(a)]
    return { from: Math.floor(from.getTime() / 1000), to: Math.floor(to.getTime() / 1000) + 1, fromDate: from, toDate: to }
  })

  const label = computed(() => {
    const a = anchor.value
    if (mode.value === 'day') return format(a, 'EEEE d MMMM yyyy', { locale: nlBE })
    if (mode.value === 'month') return format(a, 'MMMM yyyy', { locale: nlBE })
    return format(a, 'yyyy')
  })

  const isCurrent = computed(() => !isAfter(new Date(), range.value.toDate))

  function shift(dir: -1 | 1) {
    if (dir === 1 && isCurrent.value) return
    const a = anchor.value
    const next = mode.value === 'day' ? addDays(a, dir) : mode.value === 'month' ? addMonths(a, dir) : addYears(a, dir)
    anchor.value = isAfter(next, new Date()) ? new Date() : next
  }

  const today = () => {
    anchor.value = new Date()
  }

  return { mode, anchor, range, label, isCurrent, shift, today, bucket: computed(() => BUCKET[mode.value]) }
}
