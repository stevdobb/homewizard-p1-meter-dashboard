import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

export function parseTermuxBattery(output) {
  const data = JSON.parse(output)
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Ongeldige uitvoer van termux-battery-status')
  }
  if (typeof data.percentage !== 'number' || !Number.isFinite(data.percentage) || data.percentage < 0 || data.percentage > 100) {
    throw new Error('Ongeldig batterijpercentage van Termux:API')
  }

  const text = (value) => (typeof value === 'string' && value.length <= 32 ? value : null)
  return {
    percentage: Math.round(data.percentage),
    status: text(data.status),
    plugged: text(data.plugged),
    health: text(data.health),
    temperatureC: typeof data.temperature === 'number' && Number.isFinite(data.temperature) ? data.temperature : null,
  }
}

export async function readTermuxBattery() {
  const { stdout } = await execFileAsync('termux-battery-status', [], { timeout: 5000, maxBuffer: 16_384 })
  return parseTermuxBattery(stdout)
}
