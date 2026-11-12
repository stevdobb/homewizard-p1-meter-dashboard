<script setup lang="ts">
import { computed, ref } from 'vue'
import { useIntervalFn } from '@vueuse/core'
import { ago } from '@/lib/format'
import { useLiveStore } from '@/stores/live'

defineProps<{ showDetail?: boolean }>()
const live = useLiveStore()
const now = ref(Date.now())
useIntervalFn(() => (now.value = Date.now()), 5000)

const state = computed(() => {
  void now.value
  if (!live.data) return { label: 'Laden…', tone: 'muted' as const }
  if (!live.data.updatedAt) return { label: 'Nog geen data', tone: 'warning' as const }
  return live.online ? { label: 'Live', tone: 'good' as const } : { label: 'Agent offline', tone: 'critical' as const }
})
const updated = computed(() => {
  void now.value
  return ago(live.data?.updatedAt)
})
const dot = {
  good: 'bg-[var(--good)] [--heartbeat-color:var(--good)] animate-heartbeat',
  warning: 'bg-[var(--warning)]',
  critical: 'bg-[var(--critical)]',
  muted: 'bg-muted-foreground',
}
</script>

<template>
  <div class="flex flex-col gap-1">
    <div class="flex items-center gap-2 text-sm">
      <span class="relative inline-block size-2 shrink-0 rounded-full" :class="dot[state.tone]" aria-hidden="true" />
      <span class="font-medium">{{ state.label }}</span>
      <span v-if="!showDetail && live.data?.updatedAt" class="text-muted-foreground text-xs">· {{ updated }}</span>
    </div>
    <p v-if="showDetail" class="text-muted-foreground">
      Laatste update {{ updated }}
      <template v-if="live.data?.agent"><br />Bron: {{ live.data.agent.source }} · {{ live.data.agent.host }}</template>
    </p>
  </div>
</template>
