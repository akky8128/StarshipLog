import { describe, expect, it } from 'vitest'
import { check } from '../src/engine/conditions'
import { fixtureData, startRun } from './fixture'

const data = fixtureData()
const run = startRun(data)

describe('条件', () => {
  it('寄港地・場所・星系・地上かどうか', () => {
    expect(check({ stop: 'start' }, run)).toBe(true)
    expect(check({ stop: 'goal' }, run)).toBe(false)
    expect(check({ at: 'a_port' }, run)).toBe(true)
    expect(check({ system: 'alpha' }, run)).toBe(true)
    expect(check({ place: 'station' }, run)).toBe(true)
    expect(check({ landed: true }, run)).toBe(true)
    expect(check({ landed: false }, { ...run, landed: false })).toBe(true)
  })

  it('職業・時計・イベントの結び', () => {
    expect(check({ job: 'pilot' }, run)).toBe(true)
    expect(check({ job: 'cook' }, run)).toBe(false)
    const later = { ...run, clock: { ship: 400, home: 365.25 * 12 } }
    expect(check({ clock: 'home', gteYears: 12 }, later)).toBe(true)
    expect(check({ clock: 'ship', gteYears: 2 }, later)).toBe(false)
    expect(check({ clock: 'ship', lteYears: 1 }, later)).toBe(true)
    const resolved = { ...run, resolved: { ev_test: 'ev_test_ok' } }
    expect(check({ resolved: 'ev_test' }, run)).toBe(false)
    expect(check({ resolved: 'ev_test' }, resolved)).toBe(true)
    expect(check({ resolved: 'ev_test', is: 'ev_test_no' }, resolved)).toBe(false)
  })

  it('フラグ・数・道具・お金・組み合わせ', () => {
    const s = { ...run, flags: { a: true }, counters: { n: 3 }, items: { medpack: 1 } }
    expect(check({ flag: 'a' }, s)).toBe(true)
    expect(check({ flag: 'b', is: false }, s)).toBe(true)
    expect(check({ counter: 'n', gte: 2, lte: 3 }, s)).toBe(true)
    expect(check({ item: 'medpack' }, s)).toBe(true)
    expect(check({ afford: 'fuel' }, s)).toBe(true)
    expect(check({ afford: 'fuel' }, { ...s, stats: { ...s.stats, money: 0 } })).toBe(false)
    expect(check({ all: [{ flag: 'a' }, { not: { item: 'plate' } }] }, s)).toBe(true)
    expect(check({ any: [{ flag: 'b' }, { chapter: 'prep' }] }, s)).toBe(true)
  })
})
