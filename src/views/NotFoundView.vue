<script setup lang="ts">
import { Button } from '@/components/ui/button'
</script>

<template>
  <div class="flex min-h-dvh flex-col items-center justify-center gap-4 px-4 text-center">
    <p class="text-primary/20 text-8xl font-bold">404</p>
    <h1 class="text-2xl font-semibold">Pagina niet gevonden</h1>
    <p class="text-muted-foreground">Deze pagina bestaat niet (meer).</p>
    <Button as-child><RouterLink to="/">Naar het overzicht</RouterLink></Button>
  </div>
</template>
