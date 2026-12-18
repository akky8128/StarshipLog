import type { Cast, GameData, Look } from '../data/schema'
import type { Beat, GameEvent } from '../data/schemaStory'
import { currentArea, type Area, type AreaObjectKind } from './area'
import { beatsHere, eventHere } from './beats'
import { check } from './conditions'
import { tileOf, type TileType } from './tiles'
import type { Dir, RunState } from './state'

export { TILES, type TileType } from './tiles'

export type ObjectKind = AreaObjectKind | 'site'

export interface PlacedObject {
  readonly id: string
  readonly x: number
  readonly y: number
  /** 物の絵（SITE_ICONS）か、そこで待つ登場人物の ID */
  readonly icon?: string
  readonly kind: ObjectKind
  readonly scene: string | null
  readonly beat: Beat | null
  readonly event: GameEvent | null
  readonly label?: string
  /** 人の姿（書かれていれば） */
  readonly look?: Look
}

export function tileAt(area: Area, x: number, y: number): TileType | null {
  return tileOf(area.rows, x, y)
}

const DELTA: Record<Dir, readonly [number, number]> = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
}

export function delta(dir: Dir): readonly [number, number] {
  return DELTA[dir]
}

/** 物語の場所で登場人物が待っているなら、その人の姿 */
function waiting(cast: readonly Cast[], icon: string): { look?: Look } {
  const who = cast.find((c) => c.id === icon)
  return who ? { look: who.look ?? { kind: 'human' } } : {}
}

/** 今いる地上の地図に見えている物（人、店、船、物語とイベントの場所） */
export function visibleObjects(state: RunState, data: GameData): PlacedObject[] {
  const area = currentArea(state, data)
  if (!area) return []
  const statics: PlacedObject[] = area.objects
    .filter((o) => check(o.when, state))
    .map((o) => ({ id: o.id, x: o.x, y: o.y, ...(o.icon ? { icon: o.icon } : {}), kind: o.kind, scene: o.scene, beat: null, event: null, ...(o.look ? { look: o.look } : {}) }))
  const cast = data.scenarios[state.setup.scenario]?.cast ?? []
  const beats: PlacedObject[] = beatsHere(state, data)
    .filter((b) => !b.auto && b.icon !== undefined)
    .map((b) => {
      const slot = area.slots[b.slot ?? 'a']
      const icon = b.icon as string
      return { id: `beat_${b.id}`, x: slot.x, y: slot.y, icon, kind: 'site', scene: null, beat: b, event: null, label: slot.name, ...waiting(cast, icon) }
    })
  const event = eventHere(state, data)
  const sites: PlacedObject[] =
    event && !event.auto
      ? [{ id: `event_${event.id}`, x: area.slots.b.x, y: area.slots.b.y, icon: event.icon, kind: 'site', scene: null, beat: null, event, label: area.slots.b.name, ...waiting(event.cast ?? [], event.icon) }]
      : []
  return [...statics, ...beats, ...sites]
}

export function objectAt(state: RunState, data: GameData, x: number, y: number): PlacedObject | undefined {
  // 物語の場所を優先する（地図の物と同じ場所に置かれても見えるように）
  const found = visibleObjects(state, data).filter((o) => o.x === x && o.y === y)
  return found.find((o) => o.kind === 'site') ?? found[0]
}
