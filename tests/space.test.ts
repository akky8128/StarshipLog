import { describe, expect, it } from 'vitest'
import { reduce } from '../src/engine/game'
import { createRun } from '../src/engine/run'
import { goalPois, hazardAt, nearbyPoi, visiblePois } from '../src/engine/space'
import type { Action, FlyInput, Poi, RunState } from '../src/engine/state'
import { fixtureData } from './fixture'

const data = fixtureData()

function play(state: RunState, ...actions: Action[]): RunState {
  return actions.reduce((s, a) => reduce(s, a, data), state)
}

const fly = (input: Partial<FlyInput>, dt = 0.1): Action => ({ type: 'fly', input: { thrust: 0, turn: 0, ...input }, dt })

function times(n: number, action: Action): Action[] {
  return Array.from({ length: n }, () => action)
}

/** 宇宙に出て、ある場所の真上に止まった状態 */
function inSpace(at?: { x: number; y: number }, patch: Partial<RunState> = {}): RunState {
  const run = createRun('ソラ', 1, data)
  const base: RunState = { ...run, poi: null, mode: { kind: 'space' }, ...patch }
  return at ? { ...base, ship: { x: at.x, y: at.y, vx: 0, vy: 0, angle: 0 } } : base
}

function poiOf(run: RunState, kind: Poi['kind'], index = 0): Poi {
  const poi = run.setup.sector.pois.filter((p) => p.kind === kind)[index]
  if (!poi) throw new Error(`no ${kind}`)
  return poi
}

/** 何もない場所（危険地帯や他の場所から離れた点）を探す */
function emptySpot(run: RunState): { x: number; y: number } {
  for (let x = 20; x < run.setup.sector.width; x += 40) {
    for (let y = 20; y < run.setup.sector.height; y += 40) {
      const probe = { ...run, ship: { ...run.ship, x, y } }
      if (!hazardAt(probe) && !nearbyPoi(probe, data)) return { x, y }
    }
  }
  throw new Error('空き地がありません')
}

describe('操縦', () => {
  it('前進すると加速し、燃料を使う', () => {
    const start = inSpace()
    const spot = emptySpot(start)
    const run = { ...start, ship: { ...spot, vx: 0, vy: 0, angle: 0 } }
    const moved = play(run, ...times(10, fly({ thrust: 1 })))
    expect(moved.ship.vx).toBeGreaterThan(50)
    expect(moved.ship.x).toBeGreaterThan(spot.x)
    expect(moved.stats.fuel).toBe(run.stats.fuel - 10)
  })

  it('旋回は燃料を使わず、逆噴射で減速する', () => {
    const start = inSpace()
    const spot = emptySpot(start)
    const run = { ...start, ship: { ...spot, vx: 100, vy: 0, angle: 0 } }
    const turned = play(run, ...times(5, fly({ turn: 1 })))
    expect(turned.ship.angle).toBeCloseTo(1.5)
    expect(turned.stats.fuel).toBe(run.stats.fuel)
    const braked = play(run, ...times(5, fly({ thrust: -1 })))
    expect(braked.ship.vx).toBeLessThan(100)
  })

  it('燃料が無いと推進できず、止まると漂流の場面になる', () => {
    const start = inSpace()
    const spot = emptySpot(start)
    const run = { ...start, ship: { ...spot, vx: 0, vy: 0, angle: 0 }, stats: { ...start.stats, fuel: 0 } }
    const drifted = play(run, fly({ thrust: 1 }))
    expect(drifted.ship.vx).toBe(0)
    expect(drifted.mode).toEqual({ kind: 'scene', scene: 'adrift' })
    const rescued = play(drifted, { type: 'choose', index: 0 })
    expect(rescued.stats.fuel).toBe(20)
    expect(rescued.mode).toEqual({ kind: 'space' })
  })

  it('燃料が尽きると、流れていても数秒で減速して止まる', () => {
    const start = inSpace()
    const spot = emptySpot(start)
    const run = { ...start, ship: { ...spot, vx: 150, vy: 0, angle: 0 }, stats: { ...start.stats, fuel: 0 } }
    const after1s = play(run, ...times(10, fly({})))
    expect(Math.hypot(after1s.ship.vx, after1s.ship.vy)).toBeLessThan(150 * 0.6)
    const after8s = play(after1s, ...times(70, fly({})))
    expect(Math.hypot(after8s.ship.vx, after8s.ship.vy)).toBeLessThan(3)
  })

  it('燃料を売る場所のそばで止まっても、燃料を買うお金がなければ漂流になる', () => {
    const start = inSpace()
    const shopPoi = start.setup.sector.pois.find((p) => p.area !== null && data.areas[p.area]?.shop?.includes('fuel'))
    expect(shopPoi).toBeDefined()
    const at = { x: (shopPoi?.x ?? 0) + (shopPoi?.r ?? 0) + 5, y: shopPoi?.y ?? 0 }
    const stopped = (money: number): RunState => ({
      ...inSpace(at),
      stats: { ...start.stats, fuel: 0, money },
    })
    expect(play(stopped(100), fly({})).mode).toEqual({ kind: 'space' })
    expect(play(stopped(0), fly({})).mode).toEqual({ kind: 'scene', scene: 'adrift' })
  })

  it('星域の端では止まる', () => {
    const run = inSpace({ x: 1, y: 300 })
    const moved = play({ ...run, ship: { ...run.ship, vx: -100 } }, fly({}))
    expect(moved.ship.x).toBe(0)
    expect(moved.ship.vx).toBe(0)
  })

  it('小惑星帯では傷を負い、装甲板で半分になる。嵐では燃料を失う', () => {
    const run = inSpace()
    const rock = run.setup.sector.hazards.find((h) => h.kind === 'asteroid')
    const storm = run.setup.sector.hazards.find((h) => h.kind === 'storm')
    const inRock = inSpace(rock)
    expect(play(inRock, ...times(10, fly({}))).stats.hp).toBe(90)
    expect(play({ ...inRock, items: { plate: 1 } }, ...times(10, fly({}))).stats.hp).toBe(95)
    const inStorm = inSpace(storm)
    expect(play(inStorm, ...times(10, fly({}))).stats.fuel).toBe(inStorm.stats.fuel - 5)
  })
})

describe('近づく・降りる・調べる', () => {
  it('惑星に近づいて降りると地上を歩ける', () => {
    const run = inSpace()
    const planet = poiOf(run, 'planet')
    const near = inSpace({ x: planet.x + planet.r, y: planet.y })
    expect(nearbyPoi(near, data)?.id).toBe(planet.id)
    const landed = play(near, { type: 'approach' })
    expect(landed.poi).toBe(planet.id)
    expect(landed.area).toBe(planet.area)
    expect(['explore', 'scene']).toContain(landed.mode.kind)
  })

  it('何もない所では近づく操作をしても何も起きない', () => {
    const run = inSpace()
    const empty = { ...run, ship: { ...run.ship, ...emptySpot(run) } }
    expect(play(empty, { type: 'approach' })).toBe(empty)
  })

  it('物語の場面を待つ信号は、その章が来るまで見えない', () => {
    const run = inSpace()
    const beatSignal = run.setup.beats['b_signal']?.poi
    expect(visiblePois(run, data).some((p) => p.id === beatSignal)).toBe(false)
    const later = { ...run, chapter: 'c2' }
    expect(visiblePois(later, data).some((p) => p.id === beatSignal)).toBe(true)
    expect(goalPois(later, data).has(beatSignal ?? '')).toBe(true)
  })

  it('物語の信号を調べると、その場面に入る', () => {
    const run = inSpace()
    const poi = run.setup.sector.pois.find((p) => p.id === run.setup.beats['b_signal']?.poi) as Poi
    const scanned = play(inSpace(poi, { chapter: 'c2' }), { type: 'approach' })
    expect(scanned.mode).toEqual({ kind: 'scene', scene: 'test_signal' })
    const taken = play(scanned, { type: 'choose', index: 0 })
    expect(taken.poi).toBe(run.setup.beats['b_planet']?.poi)
    const ended = play(scanned, { type: 'choose', index: 1 })
    expect(ended.mode).toEqual({ kind: 'ending', ending: 'test_good' })
    expect(ended.discovered).toEqual(['swarm'])
  })

  it('ふつうの信号は出来事を1度だけ引き、その後は消える', () => {
    const run = inSpace()
    const reserved = run.setup.beats['b_signal']?.poi
    const signal = run.setup.sector.pois.find((p) => p.kind === 'signal' && p.id !== reserved) as Poi
    const first = play(inSpace(signal), { type: 'approach' })
    expect(first.mode).toEqual({ kind: 'scene', scene: 'merchant' })
    const back = play(first, { type: 'choose', index: 0 })
    expect(back.mode).toEqual({ kind: 'space' })
    expect(visiblePois(back, data).some((p) => p.id === signal.id)).toBe(false)
  })

  it('出来事が尽きた信号は、途切れたと伝える', () => {
    const run = inSpace()
    const reserved = run.setup.beats['b_signal']?.poi
    const signals = run.setup.sector.pois.filter((p) => p.kind === 'signal' && p.id !== reserved)
    const second = signals[1] ?? signals[0]
    const used = { ...inSpace(second), flags: { 'event:merchant': true } }
    const scanned = play(used, { type: 'approach' })
    expect(scanned.mode).toEqual({ kind: 'space' })
    expect(scanned.message).toContain('途切れた')
  })

  it('宇宙で船内を開ける', () => {
    const run = inSpace()
    const menu = play(run, { type: 'shipMenu' })
    expect(menu.mode).toEqual({ kind: 'scene', scene: 'test_ship' })
    expect(play(menu, { type: 'choose', index: 1 }).mode.kind).toBe('scene')
  })

  it('宇宙で傷が尽きると、傷の結末', () => {
    const run = inSpace()
    const rock = run.setup.sector.hazards.find((h) => h.kind === 'asteroid')
    const dying = inSpace(rock, { stats: { ...run.stats, hp: 1 } })
    expect(play(dying, ...times(10, fly({}))).mode).toEqual({ kind: 'ending', ending: 'death_wounds' })
  })
})
