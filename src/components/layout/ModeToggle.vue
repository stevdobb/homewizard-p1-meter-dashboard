<script setup lang="ts">
import { MoonStarIcon, SunIcon } from '@lucide/vue'
import { Button } from '@/components/ui/button'
import { useTheme } from '@/composables/useTheme'

const { toggle } = useTheme()
</script>

<template>
  <Button variant="ghost" size="icon" class="relative" aria-label="Thema wisselen" @click="toggle">
    <MoonStarIcon class="scale-100 transition-transform dark:scale-0" />
    <SunIcon class="absolute scale-0 transition-transform dark:scale-100" />
  </Button>
</template>
