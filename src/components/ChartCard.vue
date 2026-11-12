<script setup lang="ts">
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'

defineProps<{
  title: string
  description?: string
  loading?: boolean
  empty?: boolean
  emptyText?: string
  height?: string
}>()
</script>

<template>
  <Card class="min-w-0 gap-4">
    <CardHeader>
      <CardTitle class="text-base font-semibold">{{ title }}</CardTitle>
      <CardDescription v-if="description">{{ description }}</CardDescription>
      <CardAction v-if="$slots.action"><slot name="action" /></CardAction>
    </CardHeader>
    <CardContent class="min-w-0">
      <slot name="summary" />
      <div :style="{ height: height ?? '300px' }" class="relative w-full">
        <Skeleton v-if="loading" class="absolute inset-0" />
        <div
          v-else-if="empty"
          class="text-muted-foreground absolute inset-0 flex items-center justify-center rounded-lg border border-dashed text-center text-sm"
        >
          <p class="max-w-xs px-4">{{ emptyText ?? 'Nog geen data voor deze periode.' }}</p>
        </div>
        <slot v-else />
      </div>
      <slot name="footer" />
    </CardContent>
  </Card>
</template>
