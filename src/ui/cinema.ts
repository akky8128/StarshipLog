import type { GameData, PlaceInfo } from '../data/gameData'
import type { StarKind } from '../data/schemaWorld'
import { systemLabel } from '../engine/names'
import { nodePlace } from '../engine/route'
import type { RunState } from '../engine/state'
import { legCost } from '../engine/travel'

// 離陸・移動・着陸のアニメーション（演出）。どれを流すかは、1手の前後の周の状態の違いから決める。

export type ShotKind = 'takeoff' | 'hop' | 'jump' | 'landing'

/** 1つの演出に要る、場所の見た目と名前 */
export interface ShotPlace {
  readonly name: string
  readonly system: string
  readonly kind: PlaceInfo['kind']
  readonly color: string
  readonly accent: string
  readonly star: StarKind
}

export interface Shot {
  readonly kind: ShotKind
  readonly from: ShotPlace
  readonly to: ShotPlace
  /** 跳躍の距離（光年） */
  readonly ly: number
  /** 星空の並びを決める数 */
  readonly seed: number
}

/** 演出の長さ（ミリ秒） */
export const SHOT_MS: Readonly<Record<ShotKind, number>> = { takeoff: 2000, hop: 2000, landing: 2000, jump: 4500 }

function shotPlace(place: PlaceInfo, data: GameData): ShotPlace {
  const system = data.systems[place.system]
  return { name: place.name, system: systemLabel(system?.name ?? ''), kind: place.kind, color: place.look.color, accent: place.look.accent, star: system?.star ?? 'none' }
}

function shot(kind: ShotKind, from: PlaceInfo, to: PlaceInfo, run: RunState, data: GameData): Shot {
  const ly = kind === 'jump' ? legCost(from, to, data).ly : 0
  return { kind, from: shotPlace(from, data), to: shotPlace(to, data), ly, seed: run.seed + run.steps }
}

/** 1手の前後を比べて、流す演出を順に並べる（離陸 → 移動 → 着陸） */
export function shotsFor(prev: RunState, run: RunState, data: GameData): Shot[] {
  const from = nodePlace(prev, data)
  const to = nodePlace(run, data)
  if (!from || !to) return []
  const moved = prev.node !== run.node
  const shots: Shot[] = []
  if (prev.landed && !run.landed) shots.push(shot('takeoff', from, from, run, data))
  if (moved) shots.push(shot(from.system === to.system ? 'hop' : 'jump', from, to, run, data))
  if (run.landed && (!prev.landed || moved)) shots.push(shot('landing', to, to, run, data))
  return shots
}

/** 演出の下に出す一行 */
export function captionOf(s: Shot): string {
  if (s.kind === 'takeoff') return `${s.from.name}を飛び立つ`
  if (s.kind === 'landing') return `${s.to.name}に降りる`
  if (s.kind === 'hop') return `${s.to.name}へ`
  return `${s.to.system}へ跳ぶ　${s.ly}光年`
}
