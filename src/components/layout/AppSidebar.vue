<script setup lang="ts">
import { useRoute } from 'vue-router'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  useSidebar,
} from '@/components/ui/sidebar'
import AgentStatusBadge from '@/components/AgentStatusBadge.vue'
import AppLogo from './AppLogo.vue'
import { navGroups } from './navConfig'

const route = useRoute()
const { isMobile, setOpenMobile } = useSidebar()

const isActive = (to: string) => (to === '/' ? route.path === '/' : route.path.startsWith(to))
const onNavigate = () => {
  if (isMobile.value) setOpenMobile(false)
}
</script>

<template>
  <Sidebar collapsible="icon" variant="sidebar">
    <SidebarHeader>
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton size="lg" class="gap-2.5 bg-transparent! hover:bg-transparent! [&>svg]:size-8" as-child>
            <RouterLink to="/" @click="onNavigate">
              <AppLogo />
              <div class="flex flex-col items-start leading-tight">
                <span class="text-lg font-semibold text-nowrap">P1 Energie</span>
                <span class="text-muted-foreground text-xs font-light text-nowrap">HomeWizard dashboard</span>
              </div>
            </RouterLink>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    </SidebarHeader>

    <SidebarContent class="group-data-[collapsible=icon]:overflow-y-auto">
      <SidebarGroup v-for="group in navGroups" :key="group.label">
        <SidebarGroupLabel v-if="group.label" class="text-sidebar-foreground/50 tracking-wider uppercase">
          {{ group.label }}
        </SidebarGroupLabel>
        <SidebarGroupContent>
          <SidebarMenu>
            <SidebarMenuItem v-for="item in group.items" :key="item.to">
              <SidebarMenuButton
                as-child
                :tooltip="item.label"
                :is-active="isActive(item.to)"
                class="data-[active=true]:bg-primary/10!"
              >
                <RouterLink :to="item.to" @click="onNavigate">
                  <component :is="item.icon" />
                  <span>{{ item.label }}</span>
                </RouterLink>
              </SidebarMenuButton>
              <SidebarMenuBadge v-if="item.badge" class="bg-primary/10 rounded-full px-1.5 font-normal">
                {{ item.badge }}
              </SidebarMenuBadge>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroupContent>
      </SidebarGroup>
    </SidebarContent>

    <SidebarFooter class="group-data-[collapsible=icon]:hidden">
      <div class="bg-sidebar-accent/60 rounded-lg p-3 text-xs">
        <AgentStatusBadge show-detail />
      </div>
    </SidebarFooter>
    <SidebarRail />
  </Sidebar>
</template>
