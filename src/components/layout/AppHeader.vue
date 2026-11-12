<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { DownloadIcon, RefreshCwIcon } from '@lucide/vue'
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { SidebarTrigger } from '@/components/ui/sidebar'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import AgentStatusBadge from '@/components/AgentStatusBadge.vue'
import { usePwaInstall } from '@/composables/usePwaInstall'
import { navGroups } from './navConfig'
import ModeToggle from './ModeToggle.vue'
import ProfileDropdown from './ProfileDropdown.vue'

const route = useRoute()
const { canInstall, install } = usePwaInstall()

const crumbs = computed(() => {
  const group = navGroups.find((g) => g.items.some((i) => (i.to === '/' ? route.path === '/' : route.path.startsWith(i.to))))
  return { group: group?.label, page: route.meta.title ?? '' }
})

const reload = () => window.location.reload()
</script>

<template>
  <header class="bg-card/95 supports-[backdrop-filter]:bg-card/80 sticky top-0 z-40 border-b pt-[env(safe-area-inset-top)] backdrop-blur">
    <div class="mx-auto flex max-w-[90rem] items-center justify-between gap-4 px-4 py-2 sm:px-6">
      <div class="flex min-w-0 items-center gap-3 sm:gap-4">
        <SidebarTrigger class="[&_svg]:size-5!" />
        <Separator orientation="vertical" class="hidden h-4! sm:block" />
        <Breadcrumb class="hidden sm:block">
          <BreadcrumbList>
            <template v-if="crumbs.group">
              <BreadcrumbItem>
                <BreadcrumbLink as-child><RouterLink to="/">{{ crumbs.group }}</RouterLink></BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
            </template>
            <BreadcrumbItem>
              <BreadcrumbPage>{{ crumbs.page }}</BreadcrumbPage>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
        <span class="truncate font-medium sm:hidden">{{ crumbs.page }}</span>
      </div>
      <div class="flex items-center gap-1">
        <AgentStatusBadge class="mr-1 max-md:hidden" />
        <Tooltip v-if="canInstall">
          <TooltipTrigger as-child>
            <Button variant="ghost" size="icon" aria-label="Installeer app" @click="install">
              <DownloadIcon />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Installeer als app</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger as-child>
            <Button variant="ghost" size="icon" aria-label="Vernieuwen" @click="reload">
              <RefreshCwIcon />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Vernieuwen</TooltipContent>
        </Tooltip>
        <ModeToggle />
        <ProfileDropdown />
      </div>
    </div>
  </header>
</template>
