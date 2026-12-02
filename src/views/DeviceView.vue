<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  BatteryChargingIcon,
  CloudIcon,
  CpuIcon,
  LightbulbIcon,
  Loader2Icon,
  PowerIcon,
  RefreshCwIcon,
  ScanEyeIcon,
  ServerIcon,
  UsersIcon,
  WifiIcon,
} from '@lucide/vue'
import { toast } from 'vue-sonner'
import type { BatteryMode, BatteryPermission, CommandItem, CommandType, DeviceResponse } from '../../shared/types'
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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { useApi } from '@/composables/useApi'
import { get, post } from '@/lib/api'
import { ago, dateTime, duration, isNum, meterTime, power } from '@/lib/format'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()
const dev = useApi<DeviceResponse>(() => '/device', { refreshMs: 30_000 })
const cmds = useApi<{ commands: CommandItem[] }>(() => '/commands', { refreshMs: 30_000 })
const d = computed(() => dev.data.value)

const busy = ref<string | null>(null)
const led = ref<number[]>([100])
watch(
  () => d.value?.system?.status_led_brightness_pct,
  (v) => {
    if (isNum(v)) led.value = [v]
  },
  { immediate: true },
)

const LABELS: Record<CommandType, string> = {
  identify: 'Identificeren',
  reboot: 'Herstarten',
  system: 'Systeeminstelling',
  batteries: 'Batterij-instelling',
  refresh: 'Gegevens vernieuwen',
}

/** Stuurt een commando via de agent naar de meter en wacht op het resultaat. */
async function send(type: CommandType, payload?: Record<string, unknown>) {
  busy.value = type + JSON.stringify(payload ?? {})
  try {
    const { id } = await post<{ id: number }>('/commands', { type, payload })
    const deadline = Date.now() + 60_000
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 2000))
      const c = await get<CommandItem>(`/commands/${id}`)
      if (c.status === 'done') {
        toast.success(`${LABELS[type]} uitgevoerd`)
        break
      }
      if (c.status === 'error') {
        toast.error(`${LABELS[type]} mislukt`, { description: String(c.result ?? '') })
        break
      }
      if (Date.now() + 2000 >= deadline) toast.warning('Nog geen antwoord van de agent', { description: 'Het commando blijft 10 minuten in de wachtrij.' })
    }
  } catch (e) {
    toast.error((e as Error).message)
  } finally {
    busy.value = null
    dev.refresh(true)
    cmds.refresh(true)
  }
}

const isBusy = (type: string) => busy.value?.startsWith(type) ?? false

const rssi = computed(() => {
  const v = d.value?.system?.wifi_rssi_db
  if (!isNum(v)) return null
  if (v >= -60) return { label: 'Uitstekend', variant: 'default' as const }
  if (v >= -70) return { label: 'Goed', variant: 'secondary' as const }
  if (v >= -80) return { label: 'Matig', variant: 'outline' as const }
  return { label: 'Zwak', variant: 'destructive' as const }
})

const androidBatteryStatus = computed(() => {
  const status = d.value?.agent?.battery?.status?.toUpperCase()
  return ({
    CHARGING: 'Aan het laden',
    DISCHARGING: 'Ontladen',
    FULL: 'Vol',
    NOT_CHARGING: 'Niet aan het laden',
    UNKNOWN: 'Onbekend',
  } as Record<string, string>)[status ?? ''] ?? status ?? 'Status onbekend'
})
const androidBatteryPlugged = computed(() => {
  const plugged = d.value?.agent?.battery?.plugged?.toUpperCase()
  return ({
    PLUGGED_AC: 'Netstroom',
    PLUGGED_USB: 'USB',
    PLUGGED_WIRELESS: 'Draadloos',
    UNPLUGGED: 'Niet aangesloten',
  } as Record<string, string>)[plugged ?? ''] ?? plugged ?? 'Aansluiting onbekend'
})

const bat = computed(() => d.value?.batteries)
const batMode = ref<BatteryMode>('zero')
const batPerms = ref<BatteryPermission[]>([])
watch(
  bat,
  (b) => {
    if (b?.mode) batMode.value = b.mode
    if (b?.permissions) batPerms.value = [...b.permissions]
  },
  { immediate: true },
)
function togglePerm(p: BatteryPermission, on: boolean | 'indeterminate') {
  batPerms.value = on === true ? [...new Set([...batPerms.value, p])] : batPerms.value.filter((x) => x !== p)
}

const STATUS: Record<CommandItem['status'], { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline' }> = {
  pending: { label: 'In wachtrij', variant: 'outline' },
  sent: { label: 'Verstuurd', variant: 'secondary' },
  done: { label: 'Uitgevoerd', variant: 'default' },
  error: { label: 'Mislukt', variant: 'destructive' },
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <PageHeader title="Apparaat" description="Informatie over je HomeWizard P1-meter, de digitale meter en de lokale agent.">
      <Button v-if="auth.isAdmin" variant="outline" size="sm" :disabled="isBusy('refresh')" @click="send('refresh')">
        <Loader2Icon v-if="isBusy('refresh')" class="animate-spin" />
        <RefreshCwIcon v-else />
        Info vernieuwen
      </Button>
    </PageHeader>

    <div class="grid gap-6 lg:grid-cols-3">
      <!-- P1-meter -->
      <Card>
        <CardHeader class="flex flex-row items-center gap-3">
          <div class="bg-primary/10 text-primary flex size-10 items-center justify-center rounded-md"><CpuIcon class="size-5" /></div>
          <div>
            <CardTitle class="text-base font-semibold">{{ d?.device?.product_name ?? 'P1-meter' }}</CardTitle>
            <CardDescription>{{ d?.device?.product_type ?? '–' }}</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <dl class="grid grid-cols-2 gap-y-3 text-sm">
            <dt class="text-muted-foreground">Serienummer</dt>
            <dd class="text-right font-mono text-xs">{{ d?.device?.serial ?? '–' }}</dd>
            <dt class="text-muted-foreground">Firmware</dt>
            <dd class="text-right">{{ d?.device?.firmware_version ?? '–' }}</dd>
            <dt class="text-muted-foreground">API-versie</dt>
            <dd class="text-right">{{ d?.device?.api_version ?? '–' }}</dd>
            <dt class="text-muted-foreground">Uptime</dt>
            <dd class="text-right">{{ duration(d?.system?.uptime_s) }}</dd>
            <dt class="text-muted-foreground">Info bijgewerkt</dt>
            <dd class="text-right">{{ ago(d?.updated.device) }}</dd>
          </dl>
        </CardContent>
      </Card>

      <!-- Wifi & cloud -->
      <Card>
        <CardHeader class="flex flex-row items-center gap-3">
          <div class="bg-primary/10 text-primary flex size-10 items-center justify-center rounded-md"><WifiIcon class="size-5" /></div>
          <div>
            <CardTitle class="text-base font-semibold">Netwerk</CardTitle>
            <CardDescription>{{ d?.system?.wifi_ssid ?? '–' }}</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <dl class="grid grid-cols-2 items-center gap-y-3 text-sm">
            <dt class="text-muted-foreground">Signaalsterkte</dt>
            <dd class="flex items-center justify-end gap-2">
              {{ isNum(d?.system?.wifi_rssi_db) ? `${d!.system!.wifi_rssi_db} dB` : '–' }}
              <Badge v-if="rssi" :variant="rssi.variant">{{ rssi.label }}</Badge>
            </dd>
            <dt class="text-muted-foreground">Cloud (HomeWizard-app)</dt>
            <dd class="text-right">{{ d?.system?.cloud_enabled == null ? '–' : d.system.cloud_enabled ? 'Aan' : 'Uit' }}</dd>
            <dt class="text-muted-foreground">API v1</dt>
            <dd class="text-right">{{ d?.system?.api_v1_enabled == null ? '–' : d.system.api_v1_enabled ? 'Aan' : 'Uit' }}</dd>
            <dt class="text-muted-foreground">Status-LED</dt>
            <dd class="text-right">{{ isNum(d?.system?.status_led_brightness_pct) ? `${d!.system!.status_led_brightness_pct}%` : '–' }}</dd>
          </dl>
        </CardContent>
      </Card>

      <!-- Agent -->
      <Card>
        <CardHeader class="flex flex-row items-center gap-3">
          <div class="bg-primary/10 text-primary flex size-10 items-center justify-center rounded-md"><ServerIcon class="size-5" /></div>
          <div class="flex-1">
            <CardTitle class="text-base font-semibold">Lokale agent</CardTitle>
            <CardDescription>{{ d?.agent?.host ?? 'Niet verbonden' }}</CardDescription>
          </div>
          <Badge :variant="d?.agentOnline ? 'default' : 'destructive'">{{ d?.agentOnline ? 'Online' : 'Offline' }}</Badge>
        </CardHeader>
        <CardContent>
          <dl class="grid grid-cols-2 gap-y-3 text-sm">
            <dt class="text-muted-foreground">Laatste push</dt>
            <dd class="text-right">{{ ago(d?.lastPushAt) }}</dd>
            <dt class="text-muted-foreground">Versie</dt>
            <dd class="text-right">{{ d?.agent?.version ?? '–' }}</dd>
            <dt class="text-muted-foreground">Bron</dt>
            <dd class="text-right">{{ d?.agent?.source ?? '–' }}</dd>
            <dt class="text-muted-foreground">Interval</dt>
            <dd class="text-right">{{ d?.agent ? `push ${d.agent.pushIntervalS} s · meting ${d.agent.sampleIntervalS} s` : '–' }}</dd>
            <dt class="text-muted-foreground">Gestart</dt>
            <dd class="text-right">{{ dateTime(d?.agent?.startedAt, 'd MMM HH:mm') }}</dd>
            <dt class="text-muted-foreground">Buffer</dt>
            <dd class="text-right">{{ d?.agent ? `${d.agent.bufferedMinutes} min` : '–' }}</dd>
          </dl>
          <div v-if="d?.agent?.battery" class="mt-4 border-t pt-4">
            <div class="flex items-center justify-between gap-3 text-sm">
              <span class="text-muted-foreground">Android-batterij</span>
              <span class="font-medium tabular">{{ d.agent.battery.percentage }}% · {{ androidBatteryStatus }}</span>
            </div>
            <p class="text-muted-foreground mt-1 text-right text-xs">
              {{ androidBatteryPlugged }}
              <template v-if="isNum(d.agent.battery.temperatureC)"> · {{ d.agent.battery.temperatureC.toFixed(1) }} °C</template>
              · bijgewerkt {{ ago(d.agent.battery.updatedAt) }}
            </p>
          </div>
          <p v-if="d?.agent?.lastError" class="text-destructive mt-3 text-xs break-words">{{ d.agent.lastError }}</p>
        </CardContent>
      </Card>
    </div>

    <div class="grid gap-6 lg:grid-cols-2">
      <!-- Digitale meter -->
      <Card>
        <CardHeader>
          <CardTitle class="text-base font-semibold">Digitale meter</CardTitle>
          <CardDescription>Gegevens uit het P1-telegram</CardDescription>
        </CardHeader>
        <CardContent>
          <dl class="grid grid-cols-[auto_1fr] gap-x-6 gap-y-3 text-sm">
            <dt class="text-muted-foreground">Model</dt>
            <dd class="text-right">{{ d?.meter?.meter_model ?? '–' }}</dd>
            <dt class="text-muted-foreground">DSMR-versie</dt>
            <dd class="text-right">{{ d?.meter?.protocol_version ?? '–' }}</dd>
            <dt class="text-muted-foreground">Uniek ID</dt>
            <dd class="text-right font-mono text-xs break-all">{{ d?.meter?.unique_id ?? '–' }}</dd>
            <dt class="text-muted-foreground">Meterklok</dt>
            <dd class="text-right">{{ meterTime(d?.meter?.timestamp, 'd MMM yyyy HH:mm:ss') }}</dd>
            <dt class="text-muted-foreground">Actief tarief</dt>
            <dd class="text-right">{{ d?.meter?.tariff ?? '–' }}</dd>
            <dt class="text-muted-foreground">Gekoppelde meters</dt>
            <dd class="text-right">{{ d?.meter?.external?.map((e) => e.type.replace('_meter', '')).join(', ') || 'geen' }}</dd>
          </dl>
        </CardContent>
      </Card>

      <!-- Acties -->
      <Card>
        <CardHeader>
          <CardTitle class="text-base font-semibold">Bediening</CardTitle>
          <CardDescription>
            Wordt via de agent naar de meter gestuurd (binnen ±{{ d?.agent?.pushIntervalS ?? 10 }} s).
            <template v-if="!auth.isAdmin"> Enkel beheerders kunnen dit wijzigen.</template>
          </CardDescription>
        </CardHeader>
        <CardContent class="flex flex-col gap-5">
          <div class="flex flex-wrap gap-2">
            <Button variant="outline" :disabled="!auth.isAdmin || !d?.agentOnline || isBusy('identify')" @click="send('identify')">
              <Loader2Icon v-if="isBusy('identify')" class="animate-spin" />
              <ScanEyeIcon v-else />
              LED laten knipperen
            </Button>
            <AlertDialog>
              <AlertDialogTrigger as-child>
                <Button variant="outline" :disabled="!auth.isAdmin || !d?.agentOnline || isBusy('reboot')">
                  <Loader2Icon v-if="isBusy('reboot')" class="animate-spin" />
                  <PowerIcon v-else />
                  Herstarten
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>P1-meter herstarten?</AlertDialogTitle>
                  <AlertDialogDescription>De meter is enkele seconden onbereikbaar. Dit is normaal gezien niet nodig.</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Annuleren</AlertDialogCancel>
                  <AlertDialogAction @click="send('reboot')">Herstarten</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>

          <div class="flex flex-col gap-3">
            <div class="flex items-center justify-between">
              <Label class="flex items-center gap-2"><LightbulbIcon class="size-4" /> Helderheid status-LED</Label>
              <span class="text-sm tabular">{{ led[0] }}%</span>
            </div>
            <div class="flex items-center gap-3">
              <Slider v-model="led" :min="0" :max="100" :step="5" :disabled="!auth.isAdmin" class="flex-1" aria-label="Helderheid status-LED" />
              <Button
                size="sm"
                variant="secondary"
                :disabled="!auth.isAdmin || !d?.agentOnline || led[0] === d?.system?.status_led_brightness_pct || isBusy('system')"
                @click="send('system', { status_led_brightness_pct: led[0] })"
              >
                Toepassen
              </Button>
            </div>
          </div>

          <div class="flex items-center justify-between gap-4">
            <div>
              <Label class="flex items-center gap-2"><CloudIcon class="size-4" /> Cloudverbinding</Label>
              <p class="text-muted-foreground text-xs">Uit = enkel lokaal, geen HomeWizard-app en geen firmware-updates.</p>
            </div>
            <Switch
              :model-value="d?.system?.cloud_enabled ?? false"
              :disabled="!auth.isAdmin || !d?.agentOnline || d?.system?.cloud_enabled == null || isBusy('system')"
              aria-label="Cloudverbinding"
              @update:model-value="(v: boolean) => send('system', { cloud_enabled: v })"
            />
          </div>
          <div class="flex items-center justify-between gap-4">
            <div>
              <Label>Lokale API v1</Label>
              <p class="text-muted-foreground text-xs">Oude, onbeveiligde API (HTTP). Dit dashboard gebruikt v2.</p>
            </div>
            <Switch
              :model-value="d?.system?.api_v1_enabled ?? false"
              :disabled="!auth.isAdmin || !d?.agentOnline || d?.system?.api_v1_enabled == null || isBusy('system')"
              aria-label="API v1"
              @update:model-value="(v: boolean) => send('system', { api_v1_enabled: v })"
            />
          </div>
        </CardContent>
      </Card>
    </div>

    <!-- Plug-In Batteries -->
    <Card v-if="bat && (bat.battery_count ?? 0) > 0">
      <CardHeader class="flex flex-row items-center gap-3">
        <div class="bg-primary/10 text-primary flex size-10 items-center justify-center rounded-md"><BatteryChargingIcon class="size-5" /></div>
        <div>
          <CardTitle class="text-base font-semibold">Plug-In Batteries</CardTitle>
          <CardDescription>{{ bat.battery_count }} batterij(en) aangestuurd door de P1-meter</CardDescription>
        </div>
      </CardHeader>
      <CardContent class="grid gap-6 lg:grid-cols-2">
        <dl class="grid grid-cols-2 gap-y-3 text-sm">
          <dt class="text-muted-foreground">Vermogen</dt>
          <dd class="text-right">{{ power(bat.power_w, true) }}</dd>
          <dt class="text-muted-foreground">Doelvermogen</dt>
          <dd class="text-right">{{ power(bat.target_power_w, true) }}</dd>
          <dt class="text-muted-foreground">Max. laden</dt>
          <dd class="text-right">{{ power(bat.max_consumption_w) }}</dd>
          <dt class="text-muted-foreground">Max. ontladen</dt>
          <dd class="text-right">{{ power(bat.max_production_w) }}</dd>
          <dt class="text-muted-foreground">Volledig opladen</dt>
          <dd class="text-right">{{ bat.charge_to_full ? 'Aan' : 'Uit' }}</dd>
        </dl>
        <div class="flex flex-col gap-4">
          <div class="flex flex-col gap-2">
            <Label>Modus</Label>
            <Select v-model="batMode" :disabled="!auth.isAdmin">
              <SelectTrigger class="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="zero">Nul op de meter (standaard)</SelectItem>
                <SelectItem value="predictive">Voorspellend (vereist cloud)</SelectItem>
                <SelectItem value="standby">Stand-by</SelectItem>
                <SelectItem value="to_full">Volledig opladen</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div class="flex gap-6">
            <Label class="flex items-center gap-2 font-normal">
              <Checkbox :model-value="batPerms.includes('charge_allowed')" :disabled="!auth.isAdmin || batMode === 'to_full'" @update:model-value="(v) => togglePerm('charge_allowed', v)" />
              Laden toegestaan
            </Label>
            <Label class="flex items-center gap-2 font-normal">
              <Checkbox :model-value="batPerms.includes('discharge_allowed')" :disabled="!auth.isAdmin || batMode === 'to_full'" @update:model-value="(v) => togglePerm('discharge_allowed', v)" />
              Ontladen toegestaan
            </Label>
          </div>
          <Button
            class="self-start"
            :disabled="!auth.isAdmin || !d?.agentOnline || isBusy('batteries')"
            @click="send('batteries', batMode === 'to_full' ? { mode: 'to_full' } : { mode: batMode, permissions: batPerms })"
          >
            <Loader2Icon v-if="isBusy('batteries')" class="animate-spin" />
            Toepassen
          </Button>
        </div>
      </CardContent>
    </Card>

    <div class="grid gap-6 lg:grid-cols-2">
      <Card>
        <CardHeader class="flex flex-row items-center gap-3">
          <UsersIcon class="text-muted-foreground size-5" />
          <div>
            <CardTitle class="text-base font-semibold">Gebruikers op de P1-meter</CardTitle>
            <CardDescription>Tokens met toegang tot de lokale API</CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          <ul class="flex flex-col divide-y text-sm">
            <li v-for="u in d?.users ?? []" :key="u.name" class="flex items-center justify-between py-2">
              <span class="font-mono text-xs">{{ u.name }}</span>
              <Badge v-if="u.current" variant="secondary">deze agent</Badge>
            </li>
            <li v-if="!d?.users?.length" class="text-muted-foreground py-2">Geen gegevens.</li>
          </ul>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle class="text-base font-semibold">Recente commando's</CardTitle>
        </CardHeader>
        <CardContent class="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Actie</TableHead>
                <TableHead>Status</TableHead>
                <TableHead class="text-right">Tijd</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow v-for="c in cmds.data.value?.commands ?? []" :key="c.id">
                <TableCell>
                  {{ LABELS[c.type] ?? c.type }}
                  <span v-if="c.payload" class="text-muted-foreground block font-mono text-xs">{{ JSON.stringify(c.payload) }}</span>
                </TableCell>
                <TableCell><Badge :variant="STATUS[c.status].variant">{{ STATUS[c.status].label }}</Badge></TableCell>
                <TableCell class="text-muted-foreground text-right whitespace-nowrap">{{ dateTime(c.created_at, 'd MMM HH:mm') }} · {{ c.created_by }}</TableCell>
              </TableRow>
              <TableRow v-if="!cmds.data.value?.commands.length">
                <TableCell colspan="3" class="text-muted-foreground">Nog geen commando's.</TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  </div>
</template>
