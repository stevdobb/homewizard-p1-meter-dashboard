/** Beschrijving van de meest voorkomende OBIS-codes in DSMR/eMUCs-P1 telegrammen (NL + BE). */
export const OBIS: Record<string, string> = {
  '1-3:0.2.8': 'DSMR-versie',
  '0-0:96.1.4': 'Versie (eMUCs, België)',
  '0-0:1.0.0': 'Tijdstempel telegram',
  '0-0:96.1.1': 'Identificatie elektriciteitsmeter',
  '1-0:1.8.1': 'Afname tarief 1',
  '1-0:1.8.2': 'Afname tarief 2',
  '1-0:1.8.3': 'Afname tarief 3',
  '1-0:1.8.4': 'Afname tarief 4',
  '1-0:2.8.1': 'Injectie tarief 1',
  '1-0:2.8.2': 'Injectie tarief 2',
  '1-0:2.8.3': 'Injectie tarief 3',
  '1-0:2.8.4': 'Injectie tarief 4',
  '0-0:96.14.0': 'Actief tarief',
  '1-0:1.4.0': 'Huidig kwartiergemiddelde (afname)',
  '1-0:1.6.0': 'Maandpiek (kwartier)',
  '0-0:98.1.0': 'Historiek maandpieken (13 maanden)',
  '1-0:1.7.0': 'Actueel vermogen afname',
  '1-0:2.7.0': 'Actueel vermogen injectie',
  '0-0:96.7.21': 'Aantal stroomonderbrekingen',
  '0-0:96.7.9': 'Aantal lange stroomonderbrekingen',
  '1-0:99.97.0': 'Logboek lange stroomonderbrekingen',
  '1-0:32.32.0': 'Spanningsdips L1',
  '1-0:52.32.0': 'Spanningsdips L2',
  '1-0:72.32.0': 'Spanningsdips L3',
  '1-0:32.36.0': 'Spanningspieken L1',
  '1-0:52.36.0': 'Spanningspieken L2',
  '1-0:72.36.0': 'Spanningspieken L3',
  '0-0:96.13.0': 'Tekstbericht',
  '1-0:32.7.0': 'Spanning L1',
  '1-0:52.7.0': 'Spanning L2',
  '1-0:72.7.0': 'Spanning L3',
  '1-0:31.7.0': 'Stroom L1',
  '1-0:51.7.0': 'Stroom L2',
  '1-0:71.7.0': 'Stroom L3',
  '1-0:21.7.0': 'Vermogen afname L1',
  '1-0:41.7.0': 'Vermogen afname L2',
  '1-0:61.7.0': 'Vermogen afname L3',
  '1-0:22.7.0': 'Vermogen injectie L1',
  '1-0:42.7.0': 'Vermogen injectie L2',
  '1-0:62.7.0': 'Vermogen injectie L3',
  '0-0:96.3.10': 'Stand hoofdschakelaar (BE)',
  '0-0:17.0.0': 'Vermogenslimiet (BE)',
  '1-0:31.4.0': 'Stroomlimiet zekering (BE)',
  '1-0:14.7.0': 'Netfrequentie',
}

export function describeObis(code: string): string | null {
  if (OBIS[code]) return OBIS[code]
  // M-Bus kanalen: 0-n:24.1.0 (type), 0-n:96.1.1/0 (id), 0-n:24.2.x (stand), 0-n:24.4.0 (klep)
  const m = code.match(/^0-(\d):(24\.1\.0|96\.1\.[01]|24\.2\.[13]|24\.4\.0)$/)
  if (m) {
    const ch = m[1]
    const map: Record<string, string> = {
      '24.1.0': 'apparaattype',
      '96.1.1': 'identificatie',
      '96.1.0': 'identificatie',
      '24.2.1': 'meterstand',
      '24.2.3': 'meterstand',
      '24.4.0': 'klepstand',
    }
    return `M-Bus kanaal ${ch}: ${map[m[2]]}`
  }
  return null
}

export interface TelegramLine {
  raw: string
  code: string | null
  values: string[]
  description: string | null
}

export function parseTelegram(text: string): TelegramLine[] {
  return text
    .split(/\r?\n/)
    .filter((l) => l.trim().length > 0)
    .map((raw) => {
      const m = raw.match(/^(\d+-\d+:\d+\.\d+\.\d+)((?:\([^)]*\))*)\s*$/)
      if (!m) return { raw, code: null, values: [], description: raw.startsWith('/') ? 'Header (fabrikant/type)' : raw.startsWith('!') ? 'Einde + CRC-controlegetal' : null }
      const values = [...m[2].matchAll(/\(([^)]*)\)/g)].map((x) => x[1].replace('*', ' '))
      return { raw, code: m[1], values, description: describeObis(m[1]) }
    })
}
