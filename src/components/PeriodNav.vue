<script setup lang="ts">
import { ChevronLeftIcon, ChevronRightIcon } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import type { PeriodMode } from '@/composables/usePeriod'

defineProps<{ label: string; isCurrent: boolean }>()
const mode = defineModel<PeriodMode>('mode', { required: true })
const emit = defineEmits<{ shift: [dir: -1 | 1]; today: [] }>()
</script>

<template>
  <div class="flex flex-wrap items-center justify-between gap-3">
    <Tabs v-model="mode">
      <TabsList>
        <TabsTrigger value="day">Dag</TabsTrigger>
        <TabsTrigger value="month">Maand</TabsTrigger>
        <TabsTrigger value="year">Jaar</TabsTrigger>
      </TabsList>
    </Tabs>
    <div class="flex items-center gap-1">
      <Button variant="outline" size="icon-sm" aria-label="Vorige periode" @click="emit('shift', -1)">
        <ChevronLeftIcon />
      </Button>
      <span class="min-w-40 px-2 text-center text-sm font-medium capitalize sm:min-w-56">{{ label }}</span>
      <Button variant="outline" size="icon-sm" aria-label="Volgende periode" :disabled="isCurrent" @click="emit('shift', 1)">
        <ChevronRightIcon />
      </Button>
      <Button v-if="!isCurrent" variant="ghost" size="sm" @click="emit('today')">Vandaag</Button>
    </div>
  </div>
</template>
