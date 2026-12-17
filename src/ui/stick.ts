import type { FlyInput } from '../engine/state'

/** スティックの倒し（-1〜1）。dx は右、dy は下が正 */
export interface StickVector {
  readonly dx: number
  readonly dy: number
}

/** これより浅い倒しは無視する */
const DEAD_ZONE = 0.25
/** 船の向きとのずれがこれ以内なら噴射する（ラジアン） */
const THRUST_ANGLE = 0.45
/** ずれがこれ以内なら向きを変えない */
const ALIGNED_ANGLE = 0.08

/**
 * 仮想スティックを、船の操縦（噴射と旋回）に変える。
 * スティックを倒した向きへ船を回し、向きがほぼ揃ったら噴射する。慣性はそのままなので、止まるには逆へ倒す。
 */
export function stickInput(stick: StickVector, shipAngle: number): FlyInput {
  if (Math.hypot(stick.dx, stick.dy) < DEAD_ZONE) return { thrust: 0, turn: 0 }
  const want = Math.atan2(stick.dy, stick.dx)
  const diff = Math.atan2(Math.sin(want - shipAngle), Math.cos(want - shipAngle))
  const turn = Math.abs(diff) < ALIGNED_ANGLE ? 0 : diff > 0 ? 1 : -1
  return { thrust: Math.abs(diff) < THRUST_ANGLE ? 1 : 0, turn }
}
