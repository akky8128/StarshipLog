import type { GameData } from '../data/schema'
import { reduce } from '../engine/game'
import type { FlyInput, RunState } from '../engine/state'
import { drawSpace } from './space/draw'
import { stickInput, type StickVector } from './stick'

/** 宇宙での操縦。画面全体を描き直さず、キャンバスだけを毎コマ描く。 */
export interface FlightOptions {
  readonly root: HTMLElement
  readonly data: GameData
  /** 操縦できる状態なら今の周を返す（持ち物を開いている間などは null） */
  getRun(): RunState | null
  /** 1コマ進んだ（画面は描き直さない） */
  onFrame(run: RunState): void
  /** 漂流など、宇宙以外の場面に切り替わった（画面を描き直す） */
  onChange(prev: RunState, run: RunState): void
  /** データの不備などで航行を進められなかった */
  onError(): void
  save(run: RunState): void
}

export interface Flight {
  /** キーの押し下げ・離し。操縦に使ったら true */
  key(event: KeyboardEvent, down: boolean): boolean
  /** 画面のボタンでの操縦（thrust / reverse / left / right） */
  hold(control: string, down: boolean): void
  releaseAll(): void
  /** 宇宙の画面が出ていれば、描画を始める */
  wake(): void
  /** 仮想スティックの倒し（離したら null）。倒している間はボタンやキーより優先する */
  stick(vector: StickVector | null): void
}

const KEY_CONTROLS: Readonly<Record<string, string>> = {
  ArrowUp: 'thrust',
  w: 'thrust',
  ArrowDown: 'reverse',
  s: 'reverse',
  ArrowLeft: 'left',
  a: 'left',
  ArrowRight: 'right',
  d: 'right',
}

const SAVE_INTERVAL_MS = 2000

export function inputOf(held: ReadonlySet<string>): FlyInput {
  const thrust = held.has('thrust') ? 1 : held.has('reverse') ? -1 : 0
  const turn = (held.has('right') ? 1 : 0) - (held.has('left') ? 1 : 0)
  return { thrust, turn: turn as -1 | 0 | 1 }
}

/** 描画の時計（アニメーションの間だけ使う、内側の変わる値） */
interface Clock {
  raf: number
  last: number
  lastSave: number
  time: number
}

function safeFly(opt: FlightOptions, run: RunState, input: FlyInput, dt: number): RunState | null {
  try {
    return reduce(run, { type: 'fly', input, dt }, opt.data)
  } catch (error: unknown) {
    console.error('航行を進められませんでした', error)
    return null
  }
}

/** 1コマ進めて描く。続けて描くなら true */
function step(opt: FlightOptions, held: ReadonlySet<string>, clock: Clock, now: number, stick: StickVector | null): boolean {
  const run = opt.getRun()
  const canvas = opt.root.querySelector<HTMLCanvasElement>('canvas[data-space]')
  if (!run || !canvas || run.mode.kind !== 'space') {
    // 船内や場面の間は、止まった宇宙を背景に描く
    if (run && canvas) drawSpace(canvas, run, opt.data, { time: clock.time, thrust: 0 })
    clock.last = 0
    return false
  }
  const dt = clock.last === 0 ? 0 : Math.min(0.1, (now - clock.last) / 1000)
  clock.last = now
  clock.time += dt
  const input = stick ? stickInput(stick, run.ship.angle) : inputOf(held)
  const next = dt > 0 ? safeFly(opt, run, input, dt) : run
  if (next === null) {
    opt.onError()
    return false
  }
  if (next.mode.kind !== 'space') {
    clock.last = 0
    opt.onChange(run, next)
    return false
  }
  if (next !== run) opt.onFrame(next)
  drawSpace(canvas, next, opt.data, { time: clock.time, thrust: input.thrust })
  if (now - clock.lastSave > SAVE_INTERVAL_MS) {
    opt.save(next)
    clock.lastSave = now
  }
  return true
}

function keyHandler(opt: FlightOptions, held: Set<string>): Flight['key'] {
  return (event, down) => {
    const control = KEY_CONTROLS[event.key]
    if (!control) return false
    if (!down) {
      held.delete(control)
      return false
    }
    if (opt.getRun()?.mode.kind !== 'space') return false
    held.add(control)
    return true
  }
}

export function createFlight(opt: FlightOptions): Flight {
  const held = new Set<string>()
  const clock: Clock = { raf: 0, last: 0, lastSave: 0, time: 0 }
  let stick: StickVector | null = null
  const frame = (now: number): void => {
    clock.raf = 0
    if (step(opt, held, clock, now, stick)) clock.raf = requestAnimationFrame(frame)
  }
  const wake = (): void => {
    if (clock.raf !== 0) return
    clock.last = 0
    clock.raf = requestAnimationFrame(frame)
  }
  return {
    key: keyHandler(opt, held),
    hold: (control, down) => {
      if (down) held.add(control)
      else held.delete(control)
      if (down) wake()
    },
    releaseAll: () => {
      held.clear()
      stick = null
    },
    wake,
    stick: (vector) => {
      stick = vector
      if (vector) wake()
    },
  }
}
