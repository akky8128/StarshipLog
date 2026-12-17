import { describe, expect, it } from 'vitest'
import { check } from '../src/engine/conditions'
import { createRun } from '../src/engine/run'
import type { RunState } from '../src/engine/state'
import { fixtureData, withPicks } from './fixture'

const data = fixtureData()
const run = createRun('ソラ', 7, data)

function docked(state: RunState, poiId: string | null): RunState {
  const poi = state.setup.sector.pois.find((p) => p.id === poiId)
  return { ...state, poi: poiId, area: poi?.area ?? state.area }
}

describe('条件', () => {
  it('条件がなければ常に真', () => {
    expect(check(undefined, run)).toBe(true)
  })

  it('印・数・持ち物・能力値を見る', () => {
    const s: RunState = { ...run, flags: { a: true }, counters: { trust: 2 }, items: { tank: 1 } }
    expect(check({ flag: 'a' }, s)).toBe(true)
    expect(check({ flag: 'a', is: false }, s)).toBe(false)
    expect(check({ flag: 'b', is: false }, s)).toBe(true)
    expect(check({ counter: 'trust', gte: 2, lte: 3 }, s)).toBe(true)
    expect(check({ counter: 'trust', gte: 3 }, s)).toBe(false)
    expect(check({ counter: 'none', lte: 0 }, s)).toBe(true)
    expect(check({ item: 'tank' }, s)).toBe(true)
    expect(check({ item: 'suit', has: false }, s)).toBe(true)
    expect(check({ stat: 'money', gte: 50 }, s)).toBe(true)
    expect(check({ stat: 'money', lte: 10 }, s)).toBe(false)
  })

  it('抽選・章・出会いを見る', () => {
    const s: RunState = { ...withPicks(run, { identity: 'clone' }), met: ['rio'] }
    expect(check({ pick: 'identity', is: 'clone' }, s)).toBe(true)
    expect(check({ pick: 'identity', is: 'android' }, s)).toBe(false)
    expect(check({ chapter: 'c1' }, s)).toBe(true)
    expect(check({ chapter: 'c2' }, s)).toBe(false)
    expect(check({ met: 'rio' }, s)).toBe(true)
    expect(check({ met: 'nobody' }, s)).toBe(false)
  })

  it('いる場所（地上か宇宙か、場所の種類、地図）を見る', () => {
    const planet = run.setup.sector.pois.find((p) => p.kind === 'planet')
    expect(planet).toBeDefined()
    const onPlanet = docked(run, planet?.id ?? null)
    const inSpace = docked(run, null)
    expect(check({ docked: true }, onPlanet)).toBe(true)
    expect(check({ docked: false }, inSpace)).toBe(true)
    expect(check({ place: 'planet' }, onPlanet)).toBe(true)
    expect(check({ place: 'planet' }, inSpace)).toBe(false)
    expect(check({ area: onPlanet.area }, onPlanet)).toBe(true)
    expect(check({ area: onPlanet.area }, inSpace)).toBe(false)
  })

  it('すべて・どれか・否定を組み合わせられる', () => {
    const s: RunState = { ...run, flags: { a: true } }
    expect(check({ all: [{ flag: 'a' }, { chapter: 'c1' }] }, s)).toBe(true)
    expect(check({ all: [{ flag: 'a' }, { chapter: 'c2' }] }, s)).toBe(false)
    expect(check({ any: [{ flag: 'b' }, { chapter: 'c1' }] }, s)).toBe(true)
    expect(check({ not: { flag: 'a' } }, s)).toBe(false)
  })
})
