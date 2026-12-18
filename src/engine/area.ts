import type { GameData, PlaceInfo } from '../data/gameData'
import type { Condition, Look, PlaceKind, Point } from '../data/schema'
import type { SlotId } from '../data/schemaStory'
import { generateArea } from './mapgen'
import { deriveSeed } from './rng'
import { nodePlace } from './route'
import type { RunState } from './state'

export type AreaObjectKind = 'npc' | 'thing' | 'shop' | 'ship'

/** 地図に置く物（人・物・店・船） */
export interface AreaObject {
  readonly id: string
  readonly x: number
  readonly y: number
  /** 物の絵（物・物語の場所のとき） */
  readonly icon?: string
  readonly kind: AreaObjectKind
  readonly scene: string | null
  readonly when?: Condition
  /** 人の姿（書かれていれば） */
  readonly look?: Look
}

/** 地図の中の目印になる場所（物語やイベントの場所を置く） */
export interface AreaSlot {
  readonly x: number
  readonly y: number
  readonly name: string
}

/** 自動生成した地上の地図 */
export interface Area {
  readonly id: string
  readonly name: string
  readonly kind: PlaceKind
  readonly rows: readonly string[]
  readonly start: Point
  readonly objects: readonly AreaObject[]
  readonly slots: Readonly<Record<SlotId, AreaSlot>>
  readonly theme: string
  readonly look: { readonly color: string; readonly accent: string }
  readonly hazard?: { readonly name: string; readonly damage: number }
  /** 地図のどこでも酸素が減らない（空気のある駅など） */
  readonly safeAll: boolean
}

/** 場所の名前から作る数（同じ場所なら同じ地図にするため） */
export function hashText(text: string): number {
  return [...text].reduce((h, ch) => Math.imul(h ^ (ch.codePointAt(0) ?? 0), 0x01000193) >>> 0, 0x811c9dc5)
}

/** 1つの場所について覚えておく地図の数（周ごとに1枚。古いものから忘れる） */
const SEEDS_PER_PLACE = 8
/**
 * 作った地図の控え。場所の定義そのものを鍵にするので、データを読み直せば（開発中の再読み込みや、
 * テストの別のデータ）作り直す。
 */
const cache = new WeakMap<PlaceInfo, Map<number, Area>>()

/** 周のシードと場所から地図を作る。同じ周の同じ場所は、何度降りても同じ地図になる。 */
export function areaFor(seed: number, place: PlaceInfo): Area {
  const bySeed = cache.get(place) ?? new Map<number, Area>()
  cache.set(place, bySeed)
  const hit = bySeed.get(seed)
  if (hit) return hit
  const area = generateArea(place, deriveSeed(seed, hashText(place.id)))
  if (bySeed.size >= SEEDS_PER_PLACE) bySeed.delete(bySeed.keys().next().value as number)
  bySeed.set(seed, area)
  return area
}

/** 今いる寄港地の地上の地図（地上に降りていなければ null） */
export function currentArea(state: RunState, data: GameData): Area | null {
  if (!state.landed) return null
  const place = nodePlace(state, data)
  return place ? areaFor(state.seed, place) : null
}
