import type { Area, Beat, GameData } from '../data/schema'
import { visibleBeats } from './beats'
import { check } from './conditions'
import type { Dir, RunState } from './state'

export interface TileType {
  readonly glyph: string
  readonly walkable: boolean
  /** 町や扉の上では酸素が減らない */
  readonly safe: boolean
  readonly hazard: boolean
  readonly className: string
}

export const TILES: Readonly<Record<string, TileType>> = {
  '.': { glyph: '・', walkable: true, safe: false, hazard: false, className: 'ground' },
  '*': { glyph: '＊', walkable: true, safe: false, hazard: false, className: 'deco' },
  '%': { glyph: '※', walkable: true, safe: false, hazard: true, className: 'hazard' },
  b: { glyph: '＝', walkable: true, safe: false, hazard: false, className: 'bridge' },
  '=': { glyph: '・', walkable: true, safe: true, hazard: false, className: 'floor' },
  '+': { glyph: '門', walkable: true, safe: true, hazard: false, className: 'door' },
  '^': { glyph: '山', walkable: false, safe: false, hazard: false, className: 'mountain' },
  '~': { glyph: '〜', walkable: false, safe: false, hazard: false, className: 'sea' },
  '#': { glyph: '■', walkable: false, safe: false, hazard: false, className: 'wall' },
}

export type ObjectKind = 'npc' | 'thing' | 'shop' | 'ship' | 'site'

export interface PlacedObject {
  readonly id: string
  readonly x: number
  readonly y: number
  readonly glyph: string
  readonly kind: ObjectKind
  readonly scene: string | null
  readonly beat: Beat | null
  readonly label?: string
}

export function tileAt(area: Area, x: number, y: number): TileType | null {
  const ch = area.rows[y]?.[x]
  return ch === undefined ? null : (TILES[ch] ?? null)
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

/** 今いる地上の地図に見えている物（人、店、船、物語の場所） */
export function visibleObjects(state: RunState, data: GameData): PlacedObject[] {
  const area = data.areas[state.area]
  if (!area || state.poi === null) return []
  const statics: PlacedObject[] = area.objects
    .filter((o) => check(o.when, state))
    .map((o) => ({ id: o.id, x: o.x, y: o.y, glyph: o.glyph, kind: o.kind, scene: o.scene ?? null, beat: null }))
  const sites: PlacedObject[] = visibleBeats(state, data)
    .filter(({ placement }) => placement.poi === state.poi && placement.slot !== null)
    .map(({ beat, placement }) => {
      const slot = area.slots[placement.slot as NonNullable<typeof placement.slot>]
      return { id: `beat_${beat.id}`, x: slot.x, y: slot.y, glyph: beat.glyph, kind: 'site', scene: null, beat, label: slot.name }
    })
  return [...statics, ...sites]
}

export function objectAt(state: RunState, data: GameData, x: number, y: number): PlacedObject | undefined {
  // 物語の場所を優先する（地図の物と同じ場所に置かれても見えるように）
  const found = visibleObjects(state, data).filter((o) => o.x === x && o.y === y)
  return found.find((o) => o.kind === 'site') ?? found[0]
}
