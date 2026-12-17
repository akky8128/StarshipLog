import { describe, expect, it, vi } from 'vitest'
import { reduce } from '../src/engine/game'
import { createRun } from '../src/engine/run'
import type { Dir, RunState } from '../src/engine/state'
import { walkPath } from '../src/engine/path'
import { cameraWindow, chooseView, edgeMarker } from '../src/ui/art/camera'
import { stickInput } from '../src/ui/stick'
import { vectorOf } from '../src/ui/stickPad'
import { createWalker } from '../src/ui/walker'
import { fixtureData } from './fixture'

const data = fixtureData()

/** 始まりの地図（7×5、(2,2) が危険な地形、(1,3) が船）で、(x, y) に立たせる */
function standAt(x: number, y: number): RunState {
  const run = createRun('ソラ', 1, data)
  return { ...run, mode: { kind: 'explore' }, x, y }
}

function walk(from: RunState, path: readonly Dir[]): [number, number][] {
  const step: Record<Dir, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }
  let [x, y] = [from.x, from.y]
  return path.map((d) => {
    x += step[d][0]
    y += step[d][1]
    return [x, y]
  })
}

describe('タップした所まで歩く道', () => {
  it('床をタップすると、そこまでの最短の道を返す', () => {
    const s = standAt(3, 3)
    const path = walkPath(s, data, { x: 5, y: 1 })
    expect(path).toHaveLength(4)
    expect(walk(s, path ?? []).at(-1)).toEqual([5, 1])
  })

  it('人や物をタップすると、隣まで歩いて最後の一歩でぶつかる（話す・調べる）', () => {
    const s = standAt(3, 3)
    expect(walkPath(s, data, { x: 1, y: 3 })).toEqual(['left', 'left'])
  })

  it('危険な地形は回り道できるなら避ける。危険な地形そのものをタップしたら入る', () => {
    const s = standAt(2, 3)
    const path = walkPath(s, data, { x: 2, y: 1 }) ?? []
    expect(walk(s, path)).not.toContainEqual([2, 2])
    expect(walkPath(s, data, { x: 2, y: 2 })).toEqual(['up'])
  })

  it('壁や地図の外は行けない。今いる所は空の道', () => {
    const s = standAt(3, 3)
    expect(walkPath(s, data, { x: 0, y: 0 })).toBeNull()
    expect(walkPath(s, data, { x: 40, y: 3 })).toBeNull()
    expect(walkPath(s, data, { x: 3, y: 3 })).toEqual([])
  })
})

describe('仮想スティック', () => {
  it('倒しが浅ければ何もしない', () => {
    expect(stickInput({ dx: 0.1, dy: 0 }, 0)).toEqual({ thrust: 0, turn: 0 })
  })

  it('船の向きとスティックの向きが揃っていれば噴射する', () => {
    expect(stickInput({ dx: 1, dy: 0 }, 0)).toEqual({ thrust: 1, turn: 0 })
  })

  it('向きが違えば、近い回り方で向きを変える（揃うまで噴射しない）', () => {
    expect(stickInput({ dx: 0, dy: -1 }, 0)).toEqual({ thrust: 0, turn: -1 })
    expect(stickInput({ dx: 0, dy: 1 }, 0)).toEqual({ thrust: 0, turn: 1 })
    expect(stickInput({ dx: -1, dy: 0.01 }, 0).thrust).toBe(0)
  })

  it('少しのずれなら、向きを直しながら噴射する', () => {
    expect(stickInput({ dx: 1, dy: 0.3 }, 0)).toEqual({ thrust: 1, turn: 1 })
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
    const t = setup(standAt(2, 1))
    t.walker.hold('right')
    expect(t.get()).toMatchObject({ x: 3, y: 1 })
    vi.advanceTimersByTime(2000)
    expect(t.get()).toMatchObject({ x: 5, y: 1 })
    expect(t.moves).toHaveLength(4)
    vi.useRealTimers()
  })

  it('人や物にぶつかって場面が始まったら止まる', () => {
    vi.useFakeTimers()
    const t = setup(standAt(3, 3))
    t.walker.hold('right')
    vi.advanceTimersByTime(2000)
    expect(t.get()?.mode.kind).toBe('scene')
    expect(t.moves).toHaveLength(2)
    vi.useRealTimers()
  })

  it('離すと止まる', () => {
    vi.useFakeTimers()
    const t = setup(standAt(1, 1))
    t.walker.hold('right')
    t.walker.stop()
    vi.advanceTimersByTime(2000)
    expect(t.get()).toMatchObject({ x: 2, y: 1 })
    vi.useRealTimers()
  })

  it('タップした所まで歩いて止まる。途中で歩けなくなったら止まる', () => {
    vi.useFakeTimers()
    const t = setup(standAt(3, 3))
    t.walker.to({ x: 5, y: 1 })
    vi.advanceTimersByTime(3000)
    expect(t.get()).toMatchObject({ x: 5, y: 1 })
    const u = setup(standAt(3, 3))
    u.walker.to({ x: 5, y: 1 })
    u.close()
    vi.advanceTimersByTime(3000)
    expect(u.moves).toHaveLength(1)
    vi.useRealTimers()
  })
})

describe('指の動きとスティックの倒し', () => {
  it('円の中なら比例し、外なら縁に揃える', () => {
    expect(vectorOf(28, 0, 56)).toEqual({ dx: 0.5, dy: 0 })
    const far = vectorOf(0, 300, 56)
    expect(far.dx).toBeCloseTo(0)
    expect(far.dy).toBeCloseTo(1)
  })
})
