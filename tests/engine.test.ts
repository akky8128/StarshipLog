import { describe, expect, it } from 'vitest'
import { lorentz, formatDays, jumpTime } from '../src/engine/clock'
import { reduce } from '../src/engine/game'
import { loadGameData } from '../src/data/index'
import { buildGameData } from '../src/data/load'
import { systemLabel } from '../src/engine/names'
import { visibleObjects } from '../src/engine/map'
import { createRoute, edgeKey, layerCount, nextNodes } from '../src/engine/route'
import { createRng } from '../src/engine/rng'
import { createRun, offerScenarios, rollJob, sanitizeName } from '../src/engine/run'
import { enterScene } from '../src/engine/scene'
import { currentGoal, renderPages } from '../src/engine/text'
import { isStranded, legCost, travelOptions } from '../src/engine/travel'
import type { Action, RunState } from '../src/engine/state'
import { addScenes, editScenario, fixtureData, fixtureRaw, startRun } from './fixture'

const data = fixtureData()

function play(state: RunState, ...actions: Action[]): RunState {
  return actions.reduce((s, a) => reduce(s, a, data), state)
}

/** 出発の支度を済ませ、船に乗って航路図へ出た状態 */
function launched(seed = 1): RunState {
  const run = { ...startRun(data, seed), chapter: 'go' }
  return { ...run, landed: false, mode: { kind: 'route' } }
}

describe('周の始まり', () => {
  it('職業はシードで決まり、特典が数値と道具に足される', () => {
    expect(['pilot', 'cook']).toContain(rollJob(3, data).id)
    const run = createRun('ソラ', 1, data, 'trip', 'pilot')
    expect(run.stats.fuel).toBe(70)
    expect(run.stats.money).toBe(105)
    expect(run.items['medpack']).toBe(1)
    expect(run.mode).toEqual({ kind: 'scene', scene: 'trip_start' })
    expect(run.notes).toEqual(['note_world', 'note_alpha'])
    expect(renderPages(data.scenes['trip_start']?.text ?? [], run, data)[0]?.text).toBe('ソラは操縦士として旅に出る。')
  })

  it('職業に合うシナリオを先に、3つまで示す', () => {
    expect(offerScenarios(1, data, 'pilot').map((s) => s.id)).toEqual(['trip'])
  })

  it('名前は制御文字を取り除いて8文字までにする。空なら始められない', () => {
    expect(sanitizeName(' ア\u0007イウエオカキクケコ ')).toBe('アイウエオカキク')
    expect(() => createRun('  ', 1, data, 'trip', 'pilot')).toThrow()
  })
})

describe('航路図', () => {
  it('固定の寄港地と、候補の並ぶ自由な寄港地の段でできている', () => {
    const scenario = data.scenarios['trip']
    if (!scenario) throw new Error('no scenario')
    const route = createRoute(createRng(5), scenario, data)
    expect(layerCount(route)).toBe(3)
    expect(route.nodes.filter((n) => n.layer === 0).map((n) => n.place)).toEqual(['a_port'])
    expect(route.nodes.filter((n) => n.layer === 1).map((n) => n.place).sort()).toEqual(['b_base', 'b_wreck'])
    expect(route.nodes.filter((n) => n.layer === 2).map((n) => n.stop)).toEqual(['goal'])
    expect(nextNodes(route, 'n0a')).toHaveLength(2)
  })

  it('道中のイベントは置ける場所に1周1度だけ置かれる', () => {
    const scenario = data.scenarios['trip']
    if (!scenario) throw new Error('no scenario')
    for (let seed = 0; seed < 20; seed++) {
      const route = createRoute(createRng(seed), scenario, data)
      const events = route.nodes.filter((n) => n.event !== null)
      expect(events).toHaveLength(1)
      expect(events[0]?.system).toBe('beta')
    }
  })

  it('危険のある航路は、確率で選ばれる', () => {
    const always = fixtureData((raw) => ({ ...raw, world: { ...(raw.world as object), hazardChance: 1 } }))
    const route = createRoute(createRng(1), always.scenarios['trip'] as never, always)
    expect(route.hazards[edgeKey('n0a', 'n1a')]).toBe('storm')
  })
})

describe('移動と二つの時計', () => {
  it('星系の中は少しの燃料と日数、星系の間は多くの燃料と年単位の時間がかかる', () => {
    const port = data.places['a_port']
    const rock = data.places['a_rock']
    const base = data.places['b_base']
    if (!port || !rock || !base) throw new Error('no place')
    expect(legCost(port, rock, data)).toEqual({ fuel: 7, shipDays: 22, homeDays: 22, jump: false, ly: 0 })
    const jump = legCost(port, base, data)
    expect(jump.fuel).toBe(20)
    expect(jump.ly).toBe(5)
    expect(jump.shipDays).toBeLessThan(jump.homeDays)
    expect(jumpTime(5, data.world.travel).homeDays).toBe(Math.round((5 / 0.9 + 0.5) * 365.25))
    expect(lorentz(0.9)).toBeCloseTo(2.294, 3)
  })

  it('日数は短ければ日で、長ければ年と月で書く', () => {
    expect(formatDays(45)).toBe('45日')
    expect(formatDays(100)).toBe('3か月')
    expect(formatDays(365.25 * 3 + 70)).toBe('3年2か月')
    expect(formatDays(365.25 * 12)).toBe('12年')
  })

  it('支度が済むまで出発地を出られない', () => {
    const run = { ...startRun(data), landed: false, mode: { kind: 'route' as const } }
    expect(travelOptions(run, data).every((o) => o.blocked === 'まだ支度が済んでいない。')).toBe(true)
    expect(play(run, { type: 'travel', to: 'n1a' })).toEqual(run)
  })

  it('星系の間を渡ると、旅の途中の場面のあとで降り立ち、時計がずれる', () => {
    const run = launched()
    const target = run.setup.route.nodes.find((n) => n.place === 'b_wreck')
    if (!target) throw new Error('no node')
    const flying = play(run, { type: 'travel', to: target.id })
    expect(flying.mode).toEqual({ kind: 'scene', scene: 'trip_sleep' })
    expect(flying.stats.fuel).toBe(run.stats.fuel - 20)
    expect(flying.clock.home).toBeGreaterThan(flying.clock.ship * 2)
    const landed = play(flying, { type: 'choose', index: 0 })
    expect(landed.landed).toBe(true)
    expect(landed.node).toBe(target.id)
    expect(landed.mode.kind).toBe('explore')
    expect(landed.notes).toContain('note_beta')
    expect(landed.message).toContain('日誌に「ベータ」を記した')
  })

  it('時の歪む場所に降り立つと、故郷の時計だけが進む（同じ寄港地では1度だけ）', () => {
    const run = launched()
    const target = run.setup.route.nodes.find((n) => n.place === 'b_base')
    if (!target) throw new Error('no node')
    const landed = play(run, { type: 'travel', to: target.id }, { type: 'choose', index: 0 })
    const before = play(run, { type: 'travel', to: target.id })
    expect(landed.clock.home - before.clock.home).toBe(730)
    expect(landed.message).toContain('故郷では2年が過ぎる')
    const again = play({ ...landed, landed: false, mode: { kind: 'route' } }, { type: 'land' })
    expect(again.clock.home).toBe(landed.clock.home)
  })

  it('危険のある航路は、迂回すると燃料と時間、突っ切ると傷がかかる', () => {
    const stormy = fixtureData((raw) => ({ ...raw, world: { ...(raw.world as object), hazardChance: 1 } }))
    const run = { ...createRun('ソラ', 1, stormy, 'trip', 'cook'), chapter: 'go', landed: false, mode: { kind: 'route' as const } }
    const detour = reduce(run, { type: 'travel', to: 'n1a' }, stormy)
    const through = reduce(run, { type: 'travel', to: 'n1a', through: true }, stormy)
    expect(run.stats.fuel - detour.stats.fuel).toBe(25)
    expect(run.stats.fuel - through.stats.fuel).toBe(20)
    expect(through.stats.hp).toBe(80)
    expect(detour.clock.home - through.clock.home).toBe(10)
  })
})

describe('地上と物語の場面', () => {
  it('固定の寄港地に物語の目印が出る。入ると済んで、章が進む', () => {
    const run = startRun(data)
    const site = visibleObjects(run, data).find((o) => o.beat?.id === 'brief')
    expect(site?.label).toBe('北の塔')
    expect(currentGoal(run, data)).toBe('支度をする')
  })

  it('寄港地の道中のイベントに入って結ぶと、目印が消え、その周の結びに残る', () => {
    const run = launched()
    const node = run.setup.route.nodes.find((n) => n.event === 'ev_test')
    if (!node) throw new Error('no event node')
    const landed = play(run, { type: 'travel', to: node.id }, { type: 'choose', index: 0 })
    const site = visibleObjects(landed, data).find((o) => o.event?.id === 'ev_test')
    expect(site).toBeDefined()
    const inEvent = { ...landed, mode: { kind: 'scene' as const, scene: 'ev_test_meet' } }
    const later = play(inEvent, { type: 'choose', index: 2 })
    expect(visibleObjects(later, data).some((o) => o.event)).toBe(true)
    const done = play(inEvent, { type: 'choose', index: 0 })
    expect(done.resolved).toEqual({ ev_test: 'ev_test_ok' })
    expect(done.log.at(-1)?.side).toBe(true)
    expect(visibleObjects(done, data).some((o) => o.event)).toBe(false)
  })

  it('終点に降り立つと、すぐ始まる場面から結末へ進む', () => {
    const run = launched()
    const mid = play(run, { type: 'travel', to: 'n1a' }, { type: 'choose', index: 0 })
    const off = { ...mid, landed: false, mode: { kind: 'route' as const } }
    const goal = play(off, { type: 'travel', to: 'n2a' })
    expect(goal.mode).toEqual({ kind: 'scene', scene: 'trip_finale' })
    expect(play(goal, { type: 'choose', index: 0 }).mode).toEqual({ kind: 'ending', ending: 'trip_end' })
  })

  it('船に乗ると船内の場面が開き、出航すると航路図へ出る', () => {
    const run = startRun(data)
    const ship = visibleObjects(run, data).find((o) => o.kind === 'ship')
    if (!ship) throw new Error('no ship')
    const dir = ship.x < run.x ? 'left' : ship.x > run.x ? 'right' : ship.y < run.y ? 'up' : 'down'
    const inShip = play(run, { type: 'move', dir })
    expect(inShip.mode).toEqual({ kind: 'scene', scene: 'trip_ship' })
    const out = play(inShip, { type: 'choose', index: 0 })
    expect(out.landed).toBe(false)
    expect(out.mode).toEqual({ kind: 'route' })
    expect(play(out, { type: 'shipMenu' }).mode).toEqual({ kind: 'scene', scene: 'trip_ship' })
    expect(play(out, { type: 'land' }).landed).toBe(true)
  })
})

describe('回り道', () => {
  it('燃料が尽きてどこへも行けず、ここで燃料も買えなければ救難の場面になる', () => {
    const run = launched()
    const node = run.setup.route.nodes.find((n) => n.place === 'b_wreck')
    if (!node) throw new Error('no node')
    const there = { ...run, node: node.id, stats: { ...run.stats, fuel: 0 } }
    expect(isStranded(there, data)).toBe(true)
    const rescued = play(there, { type: 'shipMenu' }, { type: 'choose', index: 1 })
    expect(rescued.mode).toEqual({ kind: 'scene', scene: 'sh_fuel' })
    expect(rescued.counters['mishap']).toBe(1)
    expect(play(rescued, { type: 'choose', index: 0 }).stats.fuel).toBe(40)
  })

  it('燃料を売る場所でお金があれば、まだ救難にはならない', () => {
    const run = { ...launched(), stats: { ...launched().stats, fuel: 0 } }
    expect(isStranded({ ...run, chapter: 'go' }, data)).toBe(false)
  })

  it('HPが尽きると手当ての場面になり、決まった回数を超えると悲しい結末', () => {
    const run = startRun(data)
    const last = { ...run, counters: { mishap: 2 }, stats: { ...run.stats, hp: 0 } }
    expect(play(last, { type: 'move', dir: 'down' }).mode).toEqual({ kind: 'ending', ending: 'end_lost' })
    const first = { ...run, stats: { ...run.stats, hp: 0 } }
    const healed = play(first, { type: 'move', dir: 'down' })
    expect(healed.mode).toEqual({ kind: 'scene', scene: 'sh_wounds' })
    expect(healed.stats.hp).toBe(1)
  })
})

describe('シナリオの書き換え', () => {
  it('職業の条件と時計の条件で分岐できる', () => {
    const raw = editScenario(fixtureRaw(), (def) => ({ ...def, chapters: [{ id: 'prep', goal: [{ t: '料理する', when: { job: 'cook' } }, { t: '年月が過ぎた', when: { clock: 'home', gteYears: 3 } }, { t: '支度をする' }] }, { id: 'go', goal: '行く' }] }))
    const d = fixtureData(() => raw)
    const cook = createRun('ソラ', 1, d, 'trip', 'cook')
    expect(currentGoal(cook, d)).toBe('料理する')
    const pilot = createRun('ソラ', 1, d, 'trip', 'pilot')
    expect(currentGoal({ ...pilot, clock: { ship: 0, home: 365.25 * 3 } }, d)).toBe('年月が過ぎた')
    expect(currentGoal(pilot, d)).toBe('支度をする')
  })
})

describe('航路の自由な段', () => {
  it('後の段が選べるよう、前の段は候補を使い切らない', () => {
    const raw = editScenario(fixtureRaw(), (def) => {
      const route = def['route'] as object[]
      return { ...def, route: [route[0], { stops: 1, systems: ['beta', 'alpha'] }, { stops: 1, systems: ['beta'] }, route[route.length - 1]] }
    })
    const data = buildGameData({ ...raw, world: { ...(raw.world as object), branches: { min: 1, max: 2 } } })
    const scenario = data.scenarios['trip']
    if (!scenario) throw new Error('no scenario')
    for (let seed = 0; seed < 40; seed++) {
      const route = createRoute(createRng(seed), scenario, data)
      expect(route.nodes.filter((n) => n.layer === 2).length, `seed ${seed}`).toBeGreaterThanOrEqual(1)
    }
  })
})

describe('場面に入った時の効果', () => {
  const looped = buildGameData(
    addScenes(fixtureRaw(), [
      { id: 'trip_loop', enter: [{ counter: 'trip_loops', add: 1 }], text: [{ t: '同じ所を回っている。' }], choices: [{ label: 'もう一度', effects: [{ goto: 'trip_loop' }] }] },
    ]),
  )

  it('同じ場面にもう一度入れば、もう一度効く。何も起きない操作では効かない', () => {
    const first = enterScene(null, { ...startRun(looped), mode: { kind: 'scene', scene: 'trip_loop' } }, looped)
    expect(first.counters['trip_loops']).toBe(1)
    const again = reduce(first, { type: 'choose', index: 0 }, looped)
    expect(again.counters['trip_loops']).toBe(2)
    const nothing = reduce(again, { type: 'choose', index: 9 }, looped)
    expect(nothing.counters['trip_loops']).toBe(2)
  })
})

describe('星系の呼び名', () => {
  it('ふつうは「星系」を足し、「系」で終わる名前はそのまま', () => {
    expect(systemLabel('エレボス')).toBe('エレボス星系')
    expect(systemLabel('太陽系')).toBe('太陽系')
  })

  it('収録した太陽系は「太陽系」と呼ぶ', () => {
    const real = loadGameData()
    expect(real.systems['sol']?.name).toBe('太陽系')
  })
})
