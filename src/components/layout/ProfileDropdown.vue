<script setup lang="ts">
import { computed } from 'vue'
import { CpuIcon, LogOutIcon, SettingsIcon } from '@lucide/vue'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const initials = computed(() => (auth.user?.username ?? '?').slice(0, 2).toUpperCase())
</script>

<template>
  <DropdownMenu>
    <DropdownMenuTrigger as-child>
      <Button variant="ghost" size="icon" class="relative rounded-full hover:bg-transparent" aria-label="Profiel">
        <Avatar class="size-8">
          <AvatarFallback class="bg-primary/10 text-xs font-semibold">{{ initials }}</AvatarFallback>
        </Avatar>
        <span class="ring-card absolute right-0.5 bottom-0.5 block size-2 rounded-full bg-[var(--good)] ring-2" />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" class="w-60">
      <DropdownMenuLabel class="flex items-center gap-3 px-2 py-2.5 font-normal">
        <Avatar class="size-10">
          <AvatarFallback class="bg-primary/10 font-semibold">{{ initials }}</AvatarFallback>
        </Avatar>
        <div class="flex flex-col">
          <span class="text-foreground text-base font-semibold">{{ auth.user?.username }}</span>
          <span class="text-muted-foreground text-sm">{{ auth.isAdmin ? 'Beheerder' : 'Alleen lezen' }}</span>
        </div>
      </DropdownMenuLabel>
      <DropdownMenuSeparator />
      <DropdownMenuGroup>
        <DropdownMenuItem as-child>
          <RouterLink to="/instellingen"><SettingsIcon /> Instellingen</RouterLink>
        </DropdownMenuItem>
        <DropdownMenuItem as-child>
          <RouterLink to="/apparaat"><CpuIcon /> Apparaat</RouterLink>
        </DropdownMenuItem>
      </DropdownMenuGroup>
      <DropdownMenuSeparator />
      <DropdownMenuItem variant="destructive" @select="auth.logout()">
        <LogOutIcon /> Afmelden
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
</template>
