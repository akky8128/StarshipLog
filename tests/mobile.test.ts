import { describe, expect, it, vi } from 'vitest'
import { currentArea, type Area } from '../src/engine/area'
import { reduce } from '../src/engine/game'
import { delta, visibleObjects } from '../src/engine/map'
import { walkPath, type Cell } from '../src/engine/path'
import type { Dir, RunState } from '../src/engine/state'
import { tileOf } from '../src/engine/tiles'
import { cameraWindow, chooseView, edgeMarker } from '../src/ui/art/camera'
import { createWalker } from '../src/ui/walker'
import { fixtureData, startRun } from './fixture'

const data = fixtureData()
const base = startRun(data)
const area = currentArea(base, data) as Area
const DIRS: readonly Dir[] = ['up', 'down', 'left', 'right']
const taken = new Set(visibleObjects(base, data).map((o) => `${o.x},${o.y}`))

/** 人も物も置かれていない、危なくない床か */
function safeFloor(x: number, y: number): boolean {
  const tile = tileOf(area.rows, x, y)
  return !!tile && tile.walkable && !tile.hazard && !taken.has(`${x},${y}`)
}

function blocked(x: number, y: number): boolean {
  return !(tileOf(area.rows, x, y)?.walkable ?? false) && !taken.has(`${x},${y}`)
}

/** 地図の (x, y) に立たせる */
function standAt(x: number, y: number): RunState {
  return { ...base, mode: { kind: 'explore' }, x, y }
}

function walk(from: Cell, path: readonly Dir[]): [number, number][] {
  let [x, y] = [from.x, from.y]
  return path.map((d) => {
    const [dx, dy] = delta(d)
    x += dx
    y += dy
    return [x, y]
  })
}

/** 始まりの場所から、危なくない床だけを通って行ける所（近い順） */
function reachable(from: Cell, ok: (x: number, y: number) => boolean): Cell[] {
  const seen = new Set([`${from.x},${from.y}`])
  const out: Cell[] = [from]
  for (let i = 0; i < out.length; i++) {
    const c = out[i] as Cell
    DIRS.forEach((d) => {
      const [dx, dy] = delta(d)
      const n = { x: c.x + dx, y: c.y + dy }
      if (seen.has(`${n.x},${n.y}`) || !ok(n.x, n.y)) return
      seen.add(`${n.x},${n.y}`)
      out.push(n)
    })
  }
  return out
}

const floors = reachable(area.start, safeFloor)
const far = floors[floors.length - 1] as Cell
const ship = visibleObjects(base, data).find((o) => o.kind === 'ship')

/** 右へ2マス歩けて、3マス目が壁になっている床 */
const corridor = floors.find((c) => safeFloor(c.x + 1, c.y) && safeFloor(c.x + 2, c.y) && blocked(c.x + 3, c.y)) as Cell

describe('タップした所まで歩く道', () => {
  it('床をタップすると、そこまでの道を返し、最後にその床に着く', () => {
    const path = walkPath(standAt(area.start.x, area.start.y), data, far) ?? []
    expect(path.length).toBeGreaterThan(0)
    expect(walk(area.start, path).at(-1)).toEqual([far.x, far.y])
  })

  it('人や物をタップすると、隣まで歩いて最後の一歩でぶつかる（話す・調べる）', () => {
    expect(ship).toBeDefined()
    const target = { x: ship?.x ?? 0, y: ship?.y ?? 0 }
    const path = walkPath(standAt(area.start.x, area.start.y), data, target) ?? []
    expect(walk(area.start, path).at(-1)).toEqual([target.x, target.y])
  })

  it('危険な地形は、避けて行けるなら避ける', () => {
    const s = standAt(area.start.x, area.start.y)
    floors.forEach((c) => {
      const steps = walk(area.start, walkPath(s, data, c) ?? [])
      expect(steps.some(([x, y]) => tileOf(area.rows, x, y)?.hazard)).toBe(false)
    })
  })

  it('壁や地図の外は行けない。今いる所は空の道', () => {
    const s = standAt(area.start.x, area.start.y)
    const wall = { x: corridor.x + 3, y: corridor.y }
    expect(walkPath(s, data, wall)).toBeNull()
    expect(walkPath(s, data, { x: 400, y: 3 })).toBeNull()
    expect(walkPath(s, data, area.start)).toEqual([])
  })
})

describe('地上の地図の見せ方', () => {
  it('広い画面では、今までどおり地図全体を出す', () => {
    expect(chooseView({ width: 640, height: 400, compact: false, wantWhole: false }, 26, 15).mode).toBe('whole')
  })

  it('スマホで地図が小さくなりすぎるなら、主人公の周りを拡大する。全体表示も選べる', () => {
    const zoom = chooseView({ width: 360, height: 300, compact: true, wantWhole: false }, 26, 15)
    expect(zoom.mode).toBe('zoom')
    expect(zoom.tile).toBeGreaterThanOrEqual(22)
    expect(zoom.canToggle).toBe(true)
    const whole = chooseView({ width: 360, height: 300, compact: true, wantWhole: true }, 26, 15)
    expect(whole.mode).toBe('whole')
    expect(whole.tile * 26).toBeLessThanOrEqual(360)
    expect(whole.tile * 15).toBeLessThanOrEqual(300)
  })

  it('狭い地図なら、スマホでも全体を十分な大きさで出し、切り替えは出さない', () => {
    const small = chooseView({ width: 360, height: 300, compact: true, wantWhole: false }, 12, 9)
    expect(small).toMatchObject({ mode: 'whole', canToggle: false })
    expect(small.tile).toBeGreaterThanOrEqual(20)
  })

  it('拡大表示の範囲は主人公を中心にし、地図の端ではみ出さない', () => {
    expect(cameraWindow(26, 15, 14, 10, { x: 13, y: 7 })).toEqual({ x: 6, y: 2, w: 14, h: 10 })
    expect(cameraWindow(26, 15, 14, 10, { x: 1, y: 1 })).toEqual({ x: 0, y: 0, w: 14, h: 10 })
    expect(cameraWindow(26, 15, 14, 10, { x: 25, y: 14 })).toEqual({ x: 12, y: 5, w: 14, h: 10 })
    expect(cameraWindow(10, 6, 14, 10, { x: 5, y: 3 })).toEqual({ x: 0, y: 0, w: 10, h: 6 })
  })

  it('範囲の外にある物語の場所は、端に向きの印を出す', () => {
    const view = { x: 6, y: 2, w: 14, h: 10 }
    expect(edgeMarker({ x: 10, y: 5 }, view)).toBeNull()
    expect(edgeMarker({ x: 25, y: 5 }, view)).toEqual({ x: 13, y: 3, dir: 'right' })
    expect(edgeMarker({ x: 1, y: 0 }, view)).toEqual({ x: 0, y: 0, dir: 'left' })
    expect(edgeMarker({ x: 10, y: 14 }, view)).toEqual({ x: 4, y: 9, dir: 'down' })
  })
})

describe('歩き続ける・タップした所へ歩く', () => {
  function setup(start: RunState) {
    let run: RunState | null = start
    const moves: Dir[] = []
    const walker = createWalker({
      data,
      getRun: () => run,
      move: (dir) => {
        moves.push(dir)
        if (run) run = reduce(run, { type: 'move', dir }, data)
      },
    })
    return { walker, moves, get: () => run, close: () => (run = null) }
  }

  it('十字ボタンを押すとすぐ1歩、押し続けると歩き続け、壁で止まる', () => {
    vi.useFakeTimers()
    const t = setup(standAt(corridor.x, corridor.y))
    t.walker.hold('right')
    expect(t.get()).toMatchObject({ x: corridor.x + 1, y: corridor.y })
    vi.advanceTimersByTime(2000)
    expect(t.get()).toMatchObject({ x: corridor.x + 2, y: corridor.y })
    expect(t.moves).toHaveLength(3)
    vi.useRealTimers()
  })

  it('船にぶつかって場面が始まったら止まる', () => {
    vi.useFakeTimers()
    const beside = DIRS.flatMap((d) => {
      const [dx, dy] = delta(d)
      const at = { x: (ship?.x ?? 0) - dx, y: (ship?.y ?? 0) - dy }
      return safeFloor(at.x, at.y) ? [{ at, d }] : []
    })[0]
    expect(beside).toBeDefined()
    const t = setup(standAt(beside?.at.x ?? 0, beside?.at.y ?? 0))
    t.walker.hold(beside?.d ?? 'up')
    vi.advanceTimersByTime(2000)
    expect(t.get()?.mode.kind).toBe('scene')
    expect(t.moves).toHaveLength(1)
    vi.useRealTimers()
  })

  it('離すと止まる', () => {
    vi.useFakeTimers()
    const t = setup(standAt(corridor.x, corridor.y))
    t.walker.hold('right')
    t.walker.stop()
    vi.advanceTimersByTime(2000)
    expect(t.get()).toMatchObject({ x: corridor.x + 1, y: corridor.y })
    vi.useRealTimers()
  })

  it('タップした所まで歩いて止まる。途中で歩けなくなったら止まる', () => {
    vi.useFakeTimers()
    const t = setup(standAt(area.start.x, area.start.y))
    t.walker.to(far)
    vi.advanceTimersByTime(60000)
    expect(t.get()).toMatchObject({ x: far.x, y: far.y })
    const u = setup(standAt(area.start.x, area.start.y))
    u.walker.to(far)
    u.close()
    vi.advanceTimersByTime(60000)
    expect(u.moves).toHaveLength(1)
    vi.useRealTimers()
  })
})
