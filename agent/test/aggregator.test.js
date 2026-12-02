import assert from 'node:assert/strict'
import { test } from 'node:test'
import { MinuteAggregator } from '../src/aggregator.js'
import { MinuteBuffer } from '../src/buffer.js'
import { Simulator } from '../src/simulator.js'
import { parseTermuxBattery } from '../src/termux-battery.js'

test('aggregeert metingen per minuut', () => {
  const out = []
  const a = new MinuteAggregator((m) => out.push(m))
  a.add({ power_w: 100, voltage_l1_v: 230, energy_import_t1_kwh: 1, energy_import_t2_kwh: 2 }, 60_000)
  a.add({ power_w: 300, voltage_l1_v: 232, energy_import_t1_kwh: 1.5, energy_import_t2_kwh: 2 }, 119_000)
  assert.equal(out.length, 0)
  a.add({ power_w: -50 }, 120_000) // nieuwe minuut → vorige afgesloten
  assert.equal(out.length, 1)
  const m = out[0]
  assert.equal(m.ts, 60)
  assert.equal(m.n, 2)
  assert.equal(m.power_avg, 200)
  assert.equal(m.power_min, 100)
  assert.equal(m.power_max, 300)
  assert.equal(m.voltage_l1, 231)
  assert.equal(m.import_t1, 1.5)
  assert.equal(m.import_kwh, 3.5) // som van tarieven als totaal ontbreekt
})

test('leest gas en water uit external', () => {
  const out = []
  const a = new MinuteAggregator((m) => out.push(m))
  a.add({
    power_w: 1,
    external: [
      { type: 'gas_meter', value: 12.5, unit: 'm3', unique_id: 'a', timestamp: '' },
      { type: 'water_meter', value: 1500, unit: 'l', unique_id: 'b', timestamp: '' },
    ],
  }, 0)
  a.flush()
  assert.equal(out[0].gas_m3, 12.5)
  assert.equal(out[0].water_m3, 1.5)
})

test('buffer bevestigt enkel verstuurde minuten', () => {
  const b = new MinuteBuffer(null)
  b.push({ ts: 60 })
  b.push({ ts: 120 })
  const sent = b.peek(1)
  b.push({ ts: 180 })
  b.ack(sent)
  assert.deepEqual(b.items.map((m) => m.ts), [120, 180])
})

test('simulator produceert stijgende tellers', () => {
  const sim = new Simulator(null)
  const t0 = Date.UTC(2026, 5, 15, 10)
  const a = sim.step(t0)
  const b = sim.step(t0 + 3600_000)
  assert.ok(b.energy_import_kwh + b.energy_export_kwh > a.energy_import_kwh + a.energy_export_kwh)
  assert.equal(typeof b.power_w, 'number')
  assert.equal(b.external[0].type, 'gas_meter')
})

test('parseert Termux-batterijstatus', () => {
  assert.deepEqual(parseTermuxBattery(JSON.stringify({
    percentage: 83,
    status: 'CHARGING',
    plugged: 'PLUGGED_USB',
    health: 'GOOD',
    temperature: 31.7,
  })), {
    percentage: 83,
    status: 'CHARGING',
    plugged: 'PLUGGED_USB',
    health: 'GOOD',
    temperatureC: 31.7,
  })
})

test('weigert ongeldige Termux-batterijpercentages', () => {
  assert.throws(() => parseTermuxBattery('{"percentage":101}'), /batterijpercentage/)
})
