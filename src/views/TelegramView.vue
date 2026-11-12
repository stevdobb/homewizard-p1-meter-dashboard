<script setup lang="ts">
import { computed, ref } from 'vue'
import { CheckIcon, CopyIcon, RefreshCwIcon } from '@lucide/vue'
import { toast } from 'vue-sonner'
import PageHeader from '@/components/PageHeader.vue'
import { Button } from '@/components/ui/button'
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useApi } from '@/composables/useApi'
import { ago } from '@/lib/format'
import { parseTelegram } from '@/lib/obis'

const tg = useApi<{ telegram: string | null; updatedAt: number | null }>(() => '/telegram', { refreshMs: 30_000 })
const view = ref<'parsed' | 'raw'>('parsed')
const copied = ref(false)

const lines = computed(() => (tg.data.value?.telegram ? parseTelegram(tg.data.value.telegram) : []))

async function copy() {
  if (!tg.data.value?.telegram) return
  try {
    await navigator.clipboard.writeText(tg.data.value.telegram)
    copied.value = true
    setTimeout(() => (copied.value = false), 1500)
  } catch {
    toast.error('Kopiëren mislukt')
  }
}
</script>

<template>
  <div class="flex flex-col gap-6">
    <PageHeader title="P1-telegram" description="Het ruwe DSMR-bericht zoals je digitale meter het via de P1-poort verstuurt (gevalideerd met CRC).">
      <Button variant="outline" size="sm" @click="tg.refresh()"><RefreshCwIcon /> Vernieuwen</Button>
    </PageHeader>

    <Card>
      <CardHeader>
        <CardTitle class="text-base font-semibold">Laatste telegram</CardTitle>
        <CardDescription>Ontvangen {{ ago(tg.data.value?.updatedAt) }} · de agent stuurt dit standaard elke minuut door</CardDescription>
        <CardAction class="flex items-center gap-2">
          <Tabs v-model="view">
            <TabsList>
              <TabsTrigger value="parsed">Ontleed</TabsTrigger>
              <TabsTrigger value="raw">Ruw</TabsTrigger>
            </TabsList>
          </Tabs>
          <Button variant="ghost" size="icon" aria-label="Kopiëren" :disabled="!tg.data.value?.telegram" @click="copy">
            <CheckIcon v-if="copied" />
            <CopyIcon v-else />
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>
        <Skeleton v-if="tg.loading.value && !tg.data.value" class="h-64 w-full" />
        <p v-else-if="!tg.data.value?.telegram" class="text-muted-foreground text-sm">Nog geen telegram ontvangen.</p>
        <pre v-else-if="view === 'raw'" class="bg-muted overflow-x-auto rounded-lg p-4 font-mono text-xs leading-relaxed">{{ tg.data.value.telegram }}</pre>
        <div v-else class="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead class="w-32">OBIS-code</TableHead>
                <TableHead>Betekenis</TableHead>
                <TableHead class="text-right">Waarde</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow v-for="(l, i) in lines" :key="i">
                <TableCell class="font-mono text-xs">{{ l.code ?? '' }}</TableCell>
                <TableCell :class="l.description ? '' : 'text-muted-foreground'">
                  {{ l.description ?? (l.code ? 'Onbekend' : l.raw) }}
                </TableCell>
                <TableCell class="text-right font-mono text-xs break-all">
                  <span v-for="(v, j) in l.values" :key="j" class="block">{{ v }}</span>
                  <span v-if="!l.code && l.description" class="text-muted-foreground">{{ l.raw }}</span>
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  </div>
</template>
