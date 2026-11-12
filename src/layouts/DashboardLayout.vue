<script setup lang="ts">
import { onBeforeUnmount } from 'vue'
import AppHeader from '@/components/layout/AppHeader.vue'
import AppSidebar from '@/components/layout/AppSidebar.vue'
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import { useLiveStore } from '@/stores/live'

// Live-status (agent online, actueel vermogen) is overal zichtbaar in header/sidebar.
const live = useLiveStore()
const unsubscribe = live.subscribe()
onBeforeUnmount(unsubscribe)
</script>

<template>
  <SidebarProvider>
    <AppSidebar />
    <SidebarInset class="flex min-w-0 flex-1 flex-col">
      <AppHeader />
      <main class="mx-auto w-full max-w-[90rem] flex-1 px-4 py-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-6">
        <RouterView v-slot="{ Component }">
          <component :is="Component" />
        </RouterView>
      </main>
      <footer class="text-muted-foreground mx-auto flex w-full max-w-[90rem] items-center justify-between gap-3 px-4 py-3 text-sm max-sm:flex-col sm:px-6">
        <p>© {{ new Date().getFullYear() }} P1 Energie · data van je HomeWizard P1-meter</p>
        <p class="max-sm:hidden">Layout gebaseerd op AdminCN (shadcn/studio)</p>
      </footer>
    </SidebarInset>
  </SidebarProvider>
</template>
