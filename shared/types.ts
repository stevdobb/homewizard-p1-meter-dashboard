/**
 * Gedeelde types tussen de Cloudflare Worker (API) en de Vue-frontend.
 * Veldnamen van de P1-meter volgen de HomeWizard API v2 exact.
 */

export type ExternalType = 'gas_meter' | 'heat_meter' | 'warm_water_meter' | 'water_meter' | 'inlet_heat_meter' | (string & {})

export interface ExternalDevice {
  unique_id: string
  type: ExternalType
  timestamp: string
  value: number
  unit: string
}

/** GET /api/measurement (P1-meter). Alle velden zijn optioneel. */
export interface P1Measurement {
  protocol_version?: number
  meter_model?: string
  unique_id?: string
  timestamp?: string
  tariff?: number
  energy_import_kwh?: number
  energy_import_t1_kwh?: number
  energy_import_t2_kwh?: number
  energy_import_t3_kwh?: number
  energy_import_t4_kwh?: number
  energy_export_kwh?: number
  energy_export_t1_kwh?: number
  energy_export_t2_kwh?: number
  energy_export_t3_kwh?: number
  energy_export_t4_kwh?: number
  power_w?: number
  power_l1_w?: number
  power_l2_w?: number
  power_l3_w?: number
  voltage_v?: number
  voltage_l1_v?: number
  voltage_l2_v?: number
  voltage_l3_v?: number
  current_a?: number
  current_l1_a?: number
  current_l2_a?: number
  current_l3_a?: number
  frequency_hz?: number
  voltage_sag_l1_count?: number
  voltage_sag_l2_count?: number
  voltage_sag_l3_count?: number
  voltage_swell_l1_count?: number
  voltage_swell_l2_count?: number
  voltage_swell_l3_count?: number
  any_power_fail_count?: number
  long_power_fail_count?: number
  average_power_15m_w?: number
  monthly_power_peak_w?: number
  monthly_power_peak_timestamp?: string
  external?: ExternalDevice[]
}

/** GET /api */
export interface DeviceInfo {
  product_name: string
  product_type: string
  serial: string
  firmware_version: string
  api_version: string
}

/** GET /api/system */
export interface SystemInfo {
  wifi_ssid?: string
  wifi_rssi_db?: number
  uptime_s?: number
  cloud_enabled?: boolean
  status_led_brightness_pct?: number
  api_v1_enabled?: boolean
}

export type BatteryMode = 'zero' | 'to_full' | 'standby' | 'predictive'
export type BatteryPermission = 'charge_allowed' | 'discharge_allowed'

/** GET /api/batteries */
export interface BatteriesInfo {
  mode?: BatteryMode
  permissions?: BatteryPermission[]
  charge_to_full?: boolean
  battery_count?: number
  power_w?: number
  target_power_w?: number
  max_consumption_w?: number
  max_production_w?: number
}

/** GET /api/user */
export interface DeviceUser {
  name: string
  current?: boolean
}

/** Geaggregeerde minuut die de agent doorstuurt. ts = begin van de minuut (unix s, UTC). */
export interface MinuteSample {
  ts: number
  n: number
  power_avg: number | null
  power_min: number | null
  power_max: number | null
  power_l1: number | null
  power_l2: number | null
  power_l3: number | null
  voltage_l1: number | null
  voltage_l2: number | null
  voltage_l3: number | null
  voltage_min: number | null
  voltage_max: number | null
  current_l1: number | null
  current_l2: number | null
  current_l3: number | null
  frequency: number | null
  avg15m: number | null
  monthly_peak_w: number | null
  monthly_peak_ts: string | null
  import_kwh: number | null
  export_kwh: number | null
  import_t1: number | null
  import_t2: number | null
  import_t3: number | null
  import_t4: number | null
  export_t1: number | null
  export_t2: number | null
  export_t3: number | null
  export_t4: number | null
  gas_m3: number | null
  water_m3: number | null
  tariff: number | null
}

export interface AgentInfo {
  version: string
  host: string
  pushIntervalS: number
  sampleIntervalS: number
  source: 'websocket' | 'http' | 'simulator'
  startedAt: number
  bufferedMinutes: number
  battery?: AgentBatteryStatus | null
  lastError?: string | null
}

export interface AgentBatteryStatus {
  percentage: number
  status: string | null
  plugged: string | null
  health: string | null
  temperatureC: number | null
  updatedAt: number
}

export type CommandType = 'identify' | 'reboot' | 'system' | 'batteries' | 'refresh'

export interface CommandResult {
  id: number
  ok: boolean
  result?: unknown
  error?: string
}

/** POST /api/agent/push */
export interface AgentPushPayload {
  agent: AgentInfo
  measurement?: P1Measurement | null
  device?: DeviceInfo | null
  system?: SystemInfo | null
  batteries?: BatteriesInfo | null
  users?: DeviceUser[] | null
  telegram?: string | null
  minutes?: MinuteSample[]
  commandResults?: CommandResult[]
}

export interface AgentCommand {
  id: number
  type: CommandType
  payload: Record<string, unknown> | null
}

export interface AgentPushResponse {
  ok: true
  acceptedMinutes: number
  commands: AgentCommand[]
}

// ---------- API-antwoorden voor de frontend ----------

export interface LiveResponse {
  measurement: P1Measurement | null
  updatedAt: number | null
  agentOnline: boolean
  agent: AgentInfo | null
}

export interface EnergyBucket {
  key: string
  ts: number
  import_kwh: number | null
  export_kwh: number | null
  import_t1: number | null
  import_t2: number | null
  import_t3: number | null
  import_t4: number | null
  export_t1: number | null
  export_t2: number | null
  export_t3: number | null
  export_t4: number | null
  gas_m3: number | null
  water_m3: number | null
  power_max: number | null
  power_avg: number | null
  peak15m_w: number | null
  cost: number | null
}

export interface EnergyResponse {
  period: 'hour' | 'day' | 'month'
  buckets: EnergyBucket[]
  totals: Omit<EnergyBucket, 'key' | 'ts' | 'power_max' | 'power_avg' | 'peak15m_w'>
}

export interface PowerPoint {
  ts: number
  power_avg: number | null
  power_min: number | null
  power_max: number | null
  power_l1: number | null
  power_l2: number | null
  power_l3: number | null
  voltage_l1: number | null
  voltage_l2: number | null
  voltage_l3: number | null
  voltage_min: number | null
  voltage_max: number | null
  current_l1: number | null
  current_l2: number | null
  current_l3: number | null
  frequency: number | null
  avg15m: number | null
}

export interface PowerResponse {
  resolution: 'minute' | 'hour'
  points: PowerPoint[]
}

export interface PeriodTotals {
  import_kwh: number | null
  export_kwh: number | null
  import_t1: number | null
  import_t2: number | null
  export_t1: number | null
  export_t2: number | null
  gas_m3: number | null
  water_m3: number | null
  cost: number | null
}

export interface OverviewResponse {
  today: PeriodTotals
  yesterday: PeriodTotals
  month: PeriodTotals
  lastMonth: PeriodTotals
  year: PeriodTotals
  capacity: CapacitySummary
  firstDataAt: number | null
}

export interface MonthPeak {
  month: string
  peak_w: number | null
  peak_ts: string | null
}

export interface CapacitySummary {
  currentMonthPeakW: number | null
  currentMonthPeakTs: string | null
  currentAvg15mW: number | null
  rolling12mAvgKw: number | null
  estimatedYearCost: number | null
  months: MonthPeak[]
}

export interface PeaksResponse extends CapacitySummary {
  today15m: { ts: number; avg15m: number | null }[]
}

export interface EventItem {
  id: number
  ts: number
  type: string
  detail: string
  value: number | null
}

export interface DeviceResponse {
  device: DeviceInfo | null
  system: SystemInfo | null
  batteries: BatteriesInfo | null
  users: DeviceUser[] | null
  agent: AgentInfo | null
  agentOnline: boolean
  lastPushAt: number | null
  updated: Record<string, number>
  meter: Pick<P1Measurement, 'meter_model' | 'protocol_version' | 'unique_id' | 'timestamp' | 'tariff' | 'external'> | null
}

export interface CommandItem {
  id: number
  type: CommandType
  payload: Record<string, unknown> | null
  status: 'pending' | 'sent' | 'done' | 'error'
  result: unknown
  created_by: string | null
  created_at: number
  updated_at: number
}

export interface Settings {
  currency: string
  priceImportT1: number
  priceImportT2: number
  priceExportT1: number
  priceExportT2: number
  priceGas: number
  priceWater: number
  capacityPricePerKwYear: number
  fixedCostPerMonth: number
  tariff1Label: string
  tariff2Label: string
  minuteRetentionDays: number
}

export const DEFAULT_SETTINGS: Settings = {
  currency: 'EUR',
  priceImportT1: 0.32,
  priceImportT2: 0.27,
  priceExportT1: 0.03,
  priceExportT2: 0.03,
  priceGas: 1.1,
  priceWater: 5.5,
  capacityPricePerKwYear: 53,
  fixedCostPerMonth: 0,
  tariff1Label: 'Dag',
  tariff2Label: 'Nacht',
  minuteRetentionDays: 35,
}

export interface UserItem {
  id: number
  username: string
  role: 'admin' | 'viewer'
  created_at: number
  last_login_at: number | null
}

export interface MeResponse {
  user: { id: number; username: string; role: 'admin' | 'viewer' }
}
