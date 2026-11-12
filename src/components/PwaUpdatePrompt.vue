<script setup lang="ts">
import { watch } from 'vue'
import { toast } from 'vue-sonner'
import { useRegisterSW } from 'virtual:pwa-register/vue'

const { needRefresh, updateServiceWorker } = useRegisterSW({
  immediate: true,
  onRegisteredSW(_url, registration) {
    // Elk uur controleren op een nieuwe versie
    if (registration) setInterval(() => registration.update(), 60 * 60 * 1000)
  },
})

watch(needRefresh, (v) => {
  if (!v) return
  toast('Nieuwe versie beschikbaar', {
    description: 'Herlaad om de laatste versie van het dashboard te gebruiken.',
    duration: Infinity,
    action: { label: 'Herladen', onClick: () => updateServiceWorker(true) },
  })
})
</script>

<template>
  <span class="hidden" />
</template>
