<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { DownloadIcon, Loader2Icon, MonitorSmartphoneIcon, Trash2Icon, UserPlusIcon } from '@lucide/vue'
import { toast } from 'vue-sonner'
import type { Settings, UserItem } from '../../shared/types'
import PageHeader from '@/components/PageHeader.vue'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { usePwaInstall } from '@/composables/usePwaInstall'
import { useTheme } from '@/composables/useTheme'
import { del, get, patch, post, qs } from '@/lib/api'
import { dateTime } from '@/lib/format'
import { useAuthStore } from '@/stores/auth'
import { useSettingsStore } from '@/stores/settings'

const auth = useAuthStore()
const store = useSettingsStore()
const { canInstall, installed, install } = usePwaInstall()
const { setTheme } = useTheme()

// ---------- Tarieven ----------
const form = ref<Settings>({ ...store.settings })
const saving = ref(false)
onMounted(async () => {
  await store.load(true).catch(() => {})
  form.value = { ...store.settings }
})

const priceFields: { key: keyof Settings; label: string; unit: string; step: string }[] = [
  { key: 'priceImportT1', label: 'Afname tarief 1', unit: '€/kWh', step: '0.0001' },
  { key: 'priceImportT2', label: 'Afname tarief 2', unit: '€/kWh', step: '0.0001' },
  { key: 'priceExportT1', label: 'Injectievergoeding tarief 1', unit: '€/kWh', step: '0.0001' },
  { key: 'priceExportT2', label: 'Injectievergoeding tarief 2', unit: '€/kWh', step: '0.0001' },
  { key: 'priceGas', label: 'Gas', unit: '€/m³', step: '0.0001' },
  { key: 'priceWater', label: 'Water', unit: '€/m³', step: '0.01' },
  { key: 'capacityPricePerKwYear', label: 'Capaciteitstarief', unit: '€/kW/jaar', step: '0.01' },
  { key: 'minuteRetentionDays', label: 'Minuutdata bewaren', unit: 'dagen', step: '1' },
]

async function saveSettings() {
  saving.value = true
  try {
    const next = { ...form.value }
    for (const f of priceFields) next[f.key] = Number(next[f.key]) as never
    await store.save(next)
    form.value = { ...store.settings }
    toast.success('Instellingen opgeslagen')
  } catch (e) {
    toast.error((e as Error).message)
  } finally {
    saving.value = false
  }
}

// ---------- Wachtwoord ----------
const pw = ref({ current: '', next: '', confirm: '' })
const pwBusy = ref(false)
async function changePassword() {
  if (pw.value.next !== pw.value.confirm) return toast.error('De nieuwe wachtwoorden komen niet overeen.')
  pwBusy.value = true
  try {
    await post('/auth/password', { current: pw.value.current, next: pw.value.next })
    pw.value = { current: '', next: '', confirm: '' }
    toast.success('Wachtwoord gewijzigd', { description: 'Andere sessies zijn afgemeld.' })
  } catch (e) {
    toast.error((e as Error).message)
  } finally {
    pwBusy.value = false
  }
}

// ---------- Gebruikers ----------
const users = ref<UserItem[]>([])
const newUser = ref({ username: '', password: '', role: 'viewer' as 'admin' | 'viewer' })
const userBusy = ref(false)
async function loadUsers() {
  if (!auth.isAdmin) return
  users.value = (await get<{ users: UserItem[] }>('/users')).users
}
watch(() => auth.isAdmin, loadUsers, { immediate: true })

async function addUser() {
  userBusy.value = true
  try {
    await post('/users', newUser.value)
    toast.success(`Gebruiker ${newUser.value.username} aangemaakt`)
    newUser.value = { username: '', password: '', role: 'viewer' }
    await loadUsers()
  } catch (e) {
    toast.error((e as Error).message)
  } finally {
    userBusy.value = false
  }
}
async function setRole(u: UserItem, role: string) {
  try {
    await patch(`/users/${u.id}`, { role })
    await loadUsers()
    toast.success('Rol aangepast')
  } catch (e) {
    toast.error((e as Error).message)
  }
}
async function removeUser(u: UserItem) {
  try {
    await del(`/users/${u.id}`)
    await loadUsers()
    toast.success(`${u.username} verwijderd`)
  } catch (e) {
    toast.error((e as Error).message)
  }
}

// ---------- Export ----------
function exportMinutes() {
  const now = Math.floor(Date.now() / 1000)
  window.location.href = `/api/export${qs({ type: 'power', from: now - 7 * 86400, to: now })}`
}
function exportMonths() {
  const now = new Date()
  const from = Math.floor(new Date(now.getFullYear() - 1, now.getMonth(), 1).getTime() / 1000)
  window.location.href = `/api/export${qs({ type: 'energy', period: 'month', from })}`
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <PageHeader title="Instellingen" description="Tarieven, account, gebruikers en app-instellingen." />

    <Tabs default-value="prices" class="gap-6">
      <TabsList class="w-full justify-start overflow-x-auto sm:w-auto">
        <TabsTrigger value="prices">Tarieven</TabsTrigger>
        <TabsTrigger value="account">Account</TabsTrigger>
        <TabsTrigger v-if="auth.isAdmin" value="users">Gebruikers</TabsTrigger>
        <TabsTrigger value="app">App & data</TabsTrigger>
      </TabsList>

      <TabsContent value="prices">
        <Card>
          <CardHeader>
            <CardTitle class="text-base font-semibold">Energieprijzen</CardTitle>
            <CardDescription>Gebruikt om kosten te schatten. Vul all-in prijzen in (incl. netkosten, heffingen en btw).</CardDescription>
          </CardHeader>
          <CardContent class="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            <div v-for="f in priceFields" :key="f.key" class="flex flex-col gap-2">
              <Label :for="f.key">{{ f.label }}</Label>
              <div class="relative">
                <Input :id="f.key" v-model="form[f.key]" type="number" :step="f.step" min="0" inputmode="decimal" :disabled="!auth.isAdmin" class="pr-24" />
                <span class="text-muted-foreground pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs">{{ f.unit }}</span>
              </div>
            </div>
            <div class="flex flex-col gap-2">
              <Label for="t1">Naam tarief 1</Label>
              <Input id="t1" v-model="form.tariff1Label" maxlength="24" :disabled="!auth.isAdmin" />
            </div>
            <div class="flex flex-col gap-2">
              <Label for="t2">Naam tarief 2</Label>
              <Input id="t2" v-model="form.tariff2Label" maxlength="24" :disabled="!auth.isAdmin" />
            </div>
            <p class="text-muted-foreground text-xs sm:col-span-2 lg:col-span-3">
              België: tarief 1 = dag (piek), tarief 2 = nacht/weekend (dal). Nederland: omgekeerd (1 = laag, 2 = normaal).
            </p>
          </CardContent>
          <CardFooter v-if="auth.isAdmin" class="justify-end">
            <Button :disabled="saving" @click="saveSettings">
              <Loader2Icon v-if="saving" class="animate-spin" /> Opslaan
            </Button>
          </CardFooter>
        </Card>
      </TabsContent>

      <TabsContent value="account">
        <Card class="max-w-xl">
          <CardHeader>
            <CardTitle class="text-base font-semibold">Wachtwoord wijzigen</CardTitle>
            <CardDescription>Aangemeld als <b>{{ auth.user?.username }}</b> ({{ auth.isAdmin ? 'beheerder' : 'alleen lezen' }}).</CardDescription>
          </CardHeader>
          <CardContent>
            <form id="pw-form" class="flex flex-col gap-4" @submit.prevent="changePassword">
              <div class="flex flex-col gap-2">
                <Label for="cur">Huidig wachtwoord</Label>
                <Input id="cur" v-model="pw.current" type="password" autocomplete="current-password" required />
              </div>
              <div class="flex flex-col gap-2">
                <Label for="new">Nieuw wachtwoord (min. 10 tekens)</Label>
                <Input id="new" v-model="pw.next" type="password" autocomplete="new-password" minlength="10" required />
              </div>
              <div class="flex flex-col gap-2">
                <Label for="conf">Herhaal nieuw wachtwoord</Label>
                <Input id="conf" v-model="pw.confirm" type="password" autocomplete="new-password" minlength="10" required />
              </div>
            </form>
          </CardContent>
          <CardFooter class="justify-end">
            <Button type="submit" form="pw-form" :disabled="pwBusy">
              <Loader2Icon v-if="pwBusy" class="animate-spin" /> Wijzigen
            </Button>
          </CardFooter>
        </Card>
      </TabsContent>

      <TabsContent v-if="auth.isAdmin" value="users" class="flex flex-col gap-6">
        <Card>
          <CardHeader>
            <CardTitle class="text-base font-semibold">Gebruikers</CardTitle>
            <CardDescription>Beheerders kunnen instellingen en de P1-meter aanpassen; lezers kunnen enkel kijken.</CardDescription>
          </CardHeader>
          <CardContent class="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Gebruiker</TableHead>
                  <TableHead>Rol</TableHead>
                  <TableHead>Laatst aangemeld</TableHead>
                  <TableHead class="w-12" />
                </TableRow>
              </TableHeader>
              <TableBody>
                <TableRow v-for="u in users" :key="u.id">
                  <TableCell class="font-medium">
                    {{ u.username }}
                    <Badge v-if="u.id === auth.user?.id" variant="secondary" class="ml-2">jij</Badge>
                  </TableCell>
                  <TableCell>
                    <Select :model-value="u.role" :disabled="u.id === auth.user?.id" @update:model-value="(v) => setRole(u, String(v))">
                      <SelectTrigger class="w-36" size="sm"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="admin">Beheerder</SelectItem>
                        <SelectItem value="viewer">Lezer</SelectItem>
                      </SelectContent>
                    </Select>
                  </TableCell>
                  <TableCell class="text-muted-foreground">{{ u.last_login_at ? dateTime(u.last_login_at) : 'nooit' }}</TableCell>
                  <TableCell>
                    <AlertDialog v-if="u.id !== auth.user?.id">
                      <AlertDialogTrigger as-child>
                        <Button variant="ghost" size="icon-sm" :aria-label="`Verwijder ${u.username}`"><Trash2Icon /></Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>{{ u.username }} verwijderen?</AlertDialogTitle>
                          <AlertDialogDescription>Deze gebruiker kan zich daarna niet meer aanmelden.</AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Annuleren</AlertDialogCancel>
                          <AlertDialogAction @click="removeUser(u)">Verwijderen</AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card class="max-w-xl">
          <CardHeader><CardTitle class="text-base font-semibold">Gebruiker toevoegen</CardTitle></CardHeader>
          <CardContent>
            <form id="user-form" class="flex flex-col gap-4" @submit.prevent="addUser">
              <div class="flex flex-col gap-2">
                <Label for="nu">Gebruikersnaam</Label>
                <Input id="nu" v-model="newUser.username" autocomplete="off" autocapitalize="none" required pattern="[a-zA-Z0-9._@-]{3,64}" />
              </div>
              <div class="flex flex-col gap-2">
                <Label for="np">Wachtwoord (min. 10 tekens)</Label>
                <Input id="np" v-model="newUser.password" type="password" autocomplete="new-password" minlength="10" required />
              </div>
              <div class="flex flex-col gap-2">
                <Label>Rol</Label>
                <Select v-model="newUser.role">
                  <SelectTrigger class="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="viewer">Lezer</SelectItem>
                    <SelectItem value="admin">Beheerder</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </form>
          </CardContent>
          <CardFooter class="justify-end">
            <Button type="submit" form="user-form" :disabled="userBusy">
              <Loader2Icon v-if="userBusy" class="animate-spin" />
              <UserPlusIcon v-else /> Toevoegen
            </Button>
          </CardFooter>
        </Card>
      </TabsContent>

      <TabsContent value="app" class="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader class="flex flex-row items-center gap-3">
            <MonitorSmartphoneIcon class="text-muted-foreground size-5" />
            <div>
              <CardTitle class="text-base font-semibold">App installeren</CardTitle>
              <CardDescription>Installeer het dashboard als app op je Android-toestel of computer.</CardDescription>
            </div>
          </CardHeader>
          <CardContent class="flex flex-col gap-4 text-sm">
            <p v-if="installed" class="text-[var(--good-text)] font-medium">Het dashboard draait als geïnstalleerde app.</p>
            <Button v-else-if="canInstall" class="self-start" @click="install"><DownloadIcon /> Installeer app</Button>
            <div v-else class="text-muted-foreground flex flex-col gap-2">
              <p><b>Android (Chrome):</b> menu ⋮ → <i>App installeren</i> of <i>Toevoegen aan startscherm</i>.</p>
              <p><b>iPhone (Safari):</b> deelknop → <i>Zet op beginscherm</i>.</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle class="text-base font-semibold">Weergave</CardTitle>
            <CardDescription>Thema van het dashboard (wordt per toestel onthouden).</CardDescription>
          </CardHeader>
          <CardContent class="flex flex-wrap gap-2">
            <Button variant="outline" @click="setTheme('light')">Licht</Button>
            <Button variant="outline" @click="setTheme('dark')">Donker</Button>
            <Button variant="outline" @click="setTheme('system')">Systeem</Button>
          </CardContent>
        </Card>

        <Card class="lg:col-span-2">
          <CardHeader>
            <CardTitle class="text-base font-semibold">Data exporteren</CardTitle>
            <CardDescription>
              Minuutdata wordt {{ store.settings.minuteRetentionDays }} dagen bewaard, uurdata blijvend (in Cloudflare D1).
            </CardDescription>
          </CardHeader>
          <CardContent class="flex flex-wrap gap-2">
            <Button variant="outline" @click="exportMinutes"><DownloadIcon /> Minuutdata (7 dagen)</Button>
            <Button variant="outline" @click="exportMonths"><DownloadIcon /> Maandtotalen (12 maanden)</Button>
          </CardContent>
        </Card>
      </TabsContent>
    </Tabs>
  </div>
</template>
