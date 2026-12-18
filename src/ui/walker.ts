import type { GameData } from '../data/schema'
import { walkPath, type Cell } from '../engine/path'
import type { Dir, RunState } from '../engine/state'

/** 押し続けたとき、歩き出すまでの間（ミリ秒） */
const HOLD_DELAY = 280
/** 歩き続けるときの1歩の間（ミリ秒） */
const STEP_INTERVAL = 150

export interface WalkerOptions {
  readonly data: GameData
  /** 歩ける状態なら今の周（場面や持ち物が開いていれば null） */
  getRun(): RunState | null
  move(dir: Dir): void
}

export interface Walker {
  /** 1歩動き、止めるまで同じ向きへ歩き続ける */
  hold(dir: Dir): void
  /** タップした所まで歩く */
  to(cell: Cell): void
  stop(): void
}

/** 十字ボタンの押し続けと、タップした所への自動の歩き。場面が始まったり、ぶつかって進めなくなったら止まる */
export function createWalker(opt: WalkerOptions): Walker {
  let timer: ReturnType<typeof setTimeout> | null = null
  const stop = (): void => {
    if (timer !== null) clearTimeout(timer)
    timer = null
  }
  /** 1歩進む。歩けない状態になった、または動けなかったら false */
  const step = (dir: Dir): boolean => {
    const before = opt.getRun()
    if (!before || before.mode.kind !== 'explore') return false
    opt.move(dir)
    const after = opt.getRun()
    return !!after && after.mode.kind === 'explore' && after.node === before.node && after.landed && (after.x !== before.x || after.y !== before.y)
  }
  const repeat = (next: () => Dir | null, delay: number): void => {
    timer = setTimeout(() => {
      const dir = next()
      if (dir === null || !step(dir)) return stop()
      repeat(next, STEP_INTERVAL)
    }, delay)
  }
  return {
    hold: (dir) => {
      stop()
      if (step(dir)) repeat(() => dir, HOLD_DELAY)
    },
    to: (cell) => {
      stop()
      const run = opt.getRun()
      if (!run || run.mode.kind !== 'explore') return
      const path = walkPath(run, opt.data, cell) ?? []
      const [first, ...rest] = path
      if (!first) return
      // 最後の一歩は人や物にぶつかる（話す・調べる）ので、動けなくても構わない
      if (!step(first) || rest.length === 0) return
      let i = 0
      repeat(() => rest[i++] ?? null, STEP_INTERVAL)
    },
    stop,
  }
}
