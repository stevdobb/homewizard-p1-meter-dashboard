-- Maandpieken (capaciteitstarief). Eén rij per maand, bijgewerkt bij elke nieuwe piek.
CREATE TABLE IF NOT EXISTS monthly_peaks (
  month TEXT PRIMARY KEY,          -- YYYY-MM (lokale tijd)
  peak_w REAL NOT NULL,
  peak_ts TEXT,                    -- tijdstip volgens de meter (lokale tijd)
  updated_at INTEGER NOT NULL
);
