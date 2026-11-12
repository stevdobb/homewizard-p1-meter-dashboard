<script setup lang="ts">
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { EyeIcon, EyeOffIcon, Loader2Icon } from '@lucide/vue'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import AppLogo from '@/components/layout/AppLogo.vue'
import ModeToggle from '@/components/layout/ModeToggle.vue'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const router = useRouter()
const route = useRoute()

const username = ref('')
const password = ref('')
const remember = ref(true)
const showPassword = ref(false)
const loading = ref(false)
const error = ref<string | null>(null)

async function submit() {
  error.value = null
  loading.value = true
  try {
    await auth.login(username.value.trim(), password.value, remember.value)
    const redirect = typeof route.query.redirect === 'string' && route.query.redirect.startsWith('/') ? route.query.redirect : '/'
    await router.replace(redirect)
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="relative flex min-h-dvh items-center justify-center overflow-hidden px-4 py-10 sm:px-6">
    <div class="absolute top-4 right-4"><ModeToggle /></div>
    <!-- Decoratieve achtergrondvorm uit het AdminCN-template -->
    <svg class="pointer-events-none absolute w-[686px] max-w-none" viewBox="0 0 686 671" fill="none" aria-hidden="true">
      <path
        d="M442.137 102.265C482.171 64.0112 545.636 65.454 583.89 105.488C622.145 145.522 620.702 208.987 580.668 247.242L242.62 570.26C202.586 608.514 139.121 607.071 100.867 567.037C62.6126 527.003 64.0555 463.538 104.09 425.283L442.137 102.265Z"
        fill="var(--primary)"
        fill-opacity="0.08"
      />
      <path
        d="M583.529 105.834C621.592 145.668 620.157 208.817 580.322 246.88L242.275 569.898C202.44 607.962 139.292 606.526 101.228 566.691C63.1649 526.857 64.6005 463.708 104.435 425.645L442.482 102.627C482.317 64.5634 545.465 65.9991 583.529 105.834Z"
        stroke="var(--primary)"
        stroke-opacity="0.2"
      />
      <circle cx="343" cy="336" r="300" stroke="var(--primary)" stroke-opacity="0.15" stroke-dasharray="8 8" />
    </svg>

    <Card class="z-10 w-full gap-6 py-6 sm:max-w-md">
      <CardHeader class="gap-6 px-6">
        <div class="flex items-center gap-3">
          <AppLogo :size="36" />
          <span class="text-xl font-semibold">P1 Energie</span>
        </div>
        <div>
          <CardTitle class="mb-2 text-2xl font-semibold">Aanmelden</CardTitle>
          <CardDescription class="text-base">Bekijk je energieverbruik live en historisch.</CardDescription>
        </div>
      </CardHeader>

      <CardContent class="px-6">
        <form class="flex flex-col gap-4" @submit.prevent="submit">
          <Alert v-if="error" variant="destructive">
            <AlertDescription>{{ error }}</AlertDescription>
          </Alert>
          <div class="flex flex-col gap-2">
            <Label for="username">Gebruikersnaam</Label>
            <Input id="username" v-model="username" autocomplete="username" autocapitalize="none" required autofocus />
          </div>
          <div class="flex flex-col gap-2">
            <Label for="password">Wachtwoord</Label>
            <div class="relative">
              <Input
                id="password"
                v-model="password"
                :type="showPassword ? 'text' : 'password'"
                autocomplete="current-password"
                required
                class="pr-10"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                class="text-muted-foreground absolute top-0.5 right-0.5 hover:bg-transparent"
                :aria-label="showPassword ? 'Verberg wachtwoord' : 'Toon wachtwoord'"
                @click="showPassword = !showPassword"
              >
                <EyeOffIcon v-if="showPassword" />
                <EyeIcon v-else />
              </Button>
            </div>
          </div>
          <div class="flex items-center gap-2">
            <Checkbox id="remember" v-model="remember" />
            <Label for="remember" class="text-muted-foreground font-normal">Aangemeld blijven (30 dagen)</Label>
          </div>
          <Button type="submit" class="w-full" :disabled="loading">
            <Loader2Icon v-if="loading" class="animate-spin" />
            Aanmelden
          </Button>
        </form>
      </CardContent>
    </Card>
  </div>
</template>
