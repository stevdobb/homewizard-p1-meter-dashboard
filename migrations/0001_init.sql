-- HomeWizard P1 Dashboard – initieel schema (Cloudflare D1 / SQLite)

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'admin' CHECK (role IN ('admin', 'viewer')),
  token_version INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  last_login_at INTEGER
);

CREATE TABLE IF NOT EXISTS login_attempts (
  ip TEXT NOT NULL,
  ts INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_login_attempts_ip_ts ON login_attempts (ip, ts);

-- Laatste toestand per sleutel: measurement, device, system, batteries, users, telegram, agent
CREATE TABLE IF NOT EXISTS state (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

-- Minuutdata (wordt na `minuteRetentionDays` opgeruimd door de cron)
CREATE TABLE IF NOT EXISTS readings_minute (
  ts INTEGER PRIMARY KEY,
  n INTEGER NOT NULL DEFAULT 1,
  power_avg REAL, power_min REAL, power_max REAL,
  power_l1 REAL, power_l2 REAL, power_l3 REAL,
  voltage_l1 REAL, voltage_l2 REAL, voltage_l3 REAL, voltage_min REAL, voltage_max REAL,
  current_l1 REAL, current_l2 REAL, current_l3 REAL,
  frequency REAL, avg15m REAL,
  monthly_peak_w REAL, monthly_peak_ts TEXT,
  import_kwh REAL, export_kwh REAL,
  import_t1 REAL, import_t2 REAL, import_t3 REAL, import_t4 REAL,
  export_t1 REAL, export_t2 REAL, export_t3 REAL, export_t4 REAL,
  gas_m3 REAL, water_m3 REAL,
  tariff INTEGER
);

-- Uurdata (blijvend). Tellerstanden = laatste waarde van het uur.
CREATE TABLE IF NOT EXISTS readings_hour (
  ts INTEGER PRIMARY KEY,
  local_day TEXT NOT NULL,
  local_month TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  power_avg REAL, power_min REAL, power_max REAL,
  power_l1 REAL, power_l2 REAL, power_l3 REAL,
  voltage_l1 REAL, voltage_l2 REAL, voltage_l3 REAL, voltage_min REAL, voltage_max REAL,
  current_l1 REAL, current_l2 REAL, current_l3 REAL,
  frequency REAL,
  avg15m_max REAL,
  monthly_peak_w REAL, monthly_peak_ts TEXT,
  import_kwh REAL, export_kwh REAL,
  import_t1 REAL, import_t2 REAL, import_t3 REAL, import_t4 REAL,
  export_t1 REAL, export_t2 REAL, export_t3 REAL, export_t4 REAL,
  gas_m3 REAL, water_m3 REAL
);
CREATE INDEX IF NOT EXISTS idx_hour_day ON readings_hour (local_day);
CREATE INDEX IF NOT EXISTS idx_hour_month ON readings_hour (local_month);

CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts INTEGER NOT NULL,
  type TEXT NOT NULL,
  detail TEXT NOT NULL,
  value REAL
);
CREATE INDEX IF NOT EXISTS idx_events_ts ON events (ts);

CREATE TABLE IF NOT EXISTS commands (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL,
  payload TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'done', 'error')),
  result TEXT,
  created_by TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_commands_status ON commands (status);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
