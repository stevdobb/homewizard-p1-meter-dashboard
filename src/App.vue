<script setup lang="ts">
import { Toaster } from '@/components/ui/sonner'
import PwaUpdatePrompt from '@/components/PwaUpdatePrompt.vue'
import { useTheme } from '@/composables/useTheme'

const { isDark } = useTheme()
</script>

<template>
  <RouterView />
  <Toaster :theme="isDark ? 'dark' : 'light'" position="top-center" rich-colors close-button />
  <PwaUpdatePrompt />
</template>
