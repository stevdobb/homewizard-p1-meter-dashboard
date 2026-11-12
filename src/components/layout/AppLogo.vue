<script setup lang="ts">
defineProps<{ size?: number }>()
</script>

<template>
  <svg :width="size ?? 32" :height="size ?? 32" viewBox="0 0 32 32" fill="none" aria-hidden="true">
    <rect width="32" height="32" rx="8" class="fill-primary" />
    <path d="M17.6 6 9.5 17.6h5.6L13.9 26l8.6-12h-5.7L17.6 6Z" class="fill-primary-foreground" />
  </svg>
</template>
