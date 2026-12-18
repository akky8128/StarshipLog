import { describe, expect, it } from 'vitest'
import type { Effect } from '../src/data/schema'
import { roll } from '../src/engine/dice'
import { applyEffects } from '../src/engine/effects'
import { buy, closeShop, shopProducts, useItem } from '../src/engine/shop'
import type { RunState } from '../src/engine/state'
import { fixtureData, startRun } from './fixture'

const data = fixtureData()
const run = startRun(data)
const apply = (effects: Effect[], state: RunState = run) => applyEffects(state, effects, data)

describe('効果', () => {
  it('数を足し、上限と下限で止める', () => {
    const s = apply([{ counter: 'trust', add: 5, max: 3 }, { counter: 'debt', add: -4, min: -2 }])
    expect(s.counters).toMatchObject({ trust: 3, debt: -2 })
  })

  it('道具を渡し、取り上げる。0になれば持ち物から消える', () => {
    const s = apply([{ give: 'plate' }, { take: 'medpack' }])
    expect(s.items['plate']).toBe(1)
    expect(s.items['medpack']).toBeUndefined()
  })

  it('人と出会い、去り、また戻る', () => {
    const s = apply([{ meet: 'trip_mate' }, { leave: 'trip_mate' }])
    expect(s.left).toContain('trip_mate')
    expect(apply([{ rejoin: 'trip_mate' }], s).left).not.toContain('trip_mate')
  })

  it('日誌を記し、イベントを結び、時を待つ', () => {
    const s = apply([{ note: 'note_beta' }, { resolve: 'ev_test_no' }, { wait: 30 }])
    expect(s.notes).toContain('note_beta')
    expect(s.resolved).toEqual({ ev_test: 'ev_test_no' })
    expect(s.clock).toEqual({ ship: run.clock.ship + 30, home: run.clock.home + 30 })
  })

  it('知らない結びは記録しない', () => {
    expect(apply([{ resolve: 'nothing' }]).resolved).toEqual({})
  })

  it('条件で分かれる', () => {
    const effect: Effect = { if: { flag: 'brave' }, then: [{ stat: 'money', add: 10 }], else: [{ stat: 'money', add: -10 }] }
    expect(apply([{ flag: 'brave' }, effect]).stats.money).toBe(run.stats.money + 10)
    expect(apply([effect]).stats.money).toBe(run.stats.money - 10)
  })

  it('運で分かれる。運を使うたびに通し番号が進み、両方の道が出る', () => {
    const effect: Effect = { chance: 0.5, then: [{ flag: 'lucky' }], else: [{ flag: 'unlucky' }] }
    const results = Array.from({ length: 20 }, (_, nonce) => apply([effect], { ...run, nonce }))
    expect(results.every((s, nonce) => s.nonce === nonce + 1)).toBe(true)
    expect(results.some((s) => s.flags['lucky'])).toBe(true)
    expect(results.some((s) => s.flags['unlucky'])).toBe(true)
  })

  it('同じ通し番号なら、同じ目が出る', () => {
    expect(roll(run).value).toBe(roll(run).value)
    expect(roll(run).state.nonce).toBe(run.nonce + 1)
  })

  it('一言つきで日誌に残す', () => {
    const s = apply([{ log: '{here}で約束した', quote: '必ず戻る' }])
    expect(s.log.at(-1)).toMatchObject({ text: `${data.places['a_port']?.name ?? ''}で約束した`, quote: '必ず戻る' })
  })

  it('地上から飛び立つと航路図に出る。宇宙ではそのまま航路図に戻る', () => {
    const up = apply([{ launch: true }])
    expect(up).toMatchObject({ landed: false, mode: { kind: 'route' } })
    expect(apply([{ launch: true }], { ...up, mode: { kind: 'scene', scene: 'x' } }).mode).toEqual({ kind: 'route' })
  })

  it('場面を移り、店を開く。結末の後は場面を動かさない', () => {
    expect(apply([{ goto: 'trip_brief' }]).mode).toEqual({ kind: 'scene', scene: 'trip_brief' })
    expect(apply([{ shop: true }]).mode).toEqual({ kind: 'shop' })
    const ended = apply([{ ending: 'trip_end' }, { goto: 'trip_brief' }, { flag: 'after' }])
    expect(ended.mode).toEqual({ kind: 'ending', ending: 'trip_end' })
    expect(ended.flags['after']).toBe(true)
  })
})

describe('店と道具', () => {
  const shop: RunState = { ...run, mode: { kind: 'shop' } }

  it('燃料・酸素・道具を買える。満タンやお金が足りないと買えない', () => {
    const low = { ...shop, stats: { ...shop.stats, fuel: 10, oxygen: 10 } }
    const fuel = buy(low, 'fuel', data)
    expect(fuel.stats.fuel).toBe(10 + data.world.products.fuel.amount)
    expect(fuel.stats.money).toBe(low.stats.money - low.setup.fuelPrice)
    expect(buy(low, 'oxygen', data).stats.oxygen).toBe(Math.min(low.stats.maxOxygen, 10 + data.world.products.oxygen.amount))
    const poor = { ...low, stats: { ...low.stats, money: 0 } }
    expect(shopProducts(poor, data).every((p) => !p.canBuy && p.reason === 'お金が足りない')).toBe(true)
    expect(buy(poor, 'medpack', data)).toBe(poor)
    expect(shopProducts(shop, data).find((p) => p.id === 'oxygen')?.reason).toBe('満タン')
  })

  it('店の外では買えず、閉じると歩く遊びに戻る', () => {
    expect(buy(run, 'medpack', data)).toBe(run)
    expect(closeShop(shop).mode).toEqual({ kind: 'explore' })
    expect(closeShop(run)).toBe(run)
  })

  it('消耗品を使うと減り、効果が出る。場面の途中や持っていない時は使えない', () => {
    const hurt = { ...run, stats: { ...run.stats, hp: 40 } }
    const used = useItem(hurt, 'medpack', data)
    expect(used.stats.hp).toBe(75)
    expect(used.items['medpack']).toBeUndefined()
    expect(useItem(used, 'medpack', data)).toBe(used)
    expect(useItem({ ...hurt, mode: { kind: 'scene', scene: 'x' } }, 'medpack', data).stats.hp).toBe(40)
    expect(useItem(hurt, 'plate', data)).toBe(hurt)
  })
})
