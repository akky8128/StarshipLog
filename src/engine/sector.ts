import type { GameData, PoiKind, Story } from '../data/schema'
import { shuffle, type Rng } from './rng'
import type { Hazard, HazardKind, Poi, Sector } from './state'

/** 種類ごとの、近づいたとみなす半径 */
export const POI_RADIUS: Readonly<Record<PoiKind, number>> = { planet: 64, station: 34, wreck: 28, signal: 22 }

const MARGIN = 120
const POI_GAP = 300
const TRIES = 60

interface Spot {
  readonly x: number
  readonly y: number
  readonly r: number
}

export function distance(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

/** 他の場所と離れた位置を探す。見つからなければ最後の候補で妥協する。 */
function place(rng: Rng, width: number, height: number, taken: readonly Spot[], r: number, gap: number): { x: number; y: number } {
  let candidate = { x: width / 2, y: height / 2 }
  for (let i = 0; i < TRIES; i++) {
    candidate = { x: rng.int(MARGIN, width - MARGIN), y: rng.int(MARGIN, height - MARGIN) }
    if (taken.every((t) => distance(t, candidate) >= t.r + r + gap)) return candidate
  }
  return candidate
}

/** 物語の場面を信号に置くぶん、信号の数を確保する */
function signalCount(data: GameData, story: Story): number {
  const needed = story.beats.filter((b) => b.at === 'signal' || (typeof b.at === 'object' && 'kind' in b.at && b.at.kind === 'signal')).length
  return Math.max(data.world.sector.counts.signal, needed + 2)
}

function areaPoi(id: string, data: GameData, x: number, y: number): Poi {
  const area = data.areas[id]
  if (!area) throw new Error(`地図がありません: ${id}`)
  return { id, kind: area.kind, x, y, r: POI_RADIUS[area.kind], name: area.name, area: id }
}

/** 周ごとの星域を作る。物語の始まりの場所は必ず含め、物語が好む地図（prefer）は優先して入れる。 */
export function createSector(rng: Rng, data: GameData, story: Story, prefer: readonly string[] = []): Sector {
  const { width, height, counts, asteroids, storms } = data.world.sector
  const start = story.start.area
  const spots: Spot[] = []
  const pois: Poi[] = []
  const add = (makePoi: (x: number, y: number) => Poi, r: number): void => {
    const at = place(rng, width, height, spots, r, POI_GAP)
    const poi = makePoi(at.x, at.y)
    pois.push(poi)
    spots.push({ x: poi.x, y: poi.y, r: poi.r })
  }
  const startKind = data.areas[start]?.kind ?? 'wreck'
  add((x, y) => areaPoi(start, data, x, y), POI_RADIUS[startKind])
  ;(['planet', 'station', 'wreck'] as const).forEach((kind) => {
    const pool = shuffle(rng, data.world.areaPools[kind].filter((id) => id !== start))
    const ordered = [...pool.filter((id) => prefer.includes(id)), ...pool.filter((id) => !prefer.includes(id))]
    ordered.slice(0, counts[kind]).forEach((id) => add((x, y) => areaPoi(id, data, x, y), POI_RADIUS[kind]))
  })
  for (let i = 0; i < signalCount(data, story); i++) {
    add((x, y) => ({ id: `signal${i + 1}`, kind: 'signal', x, y, r: POI_RADIUS.signal, name: '正体不明の信号', area: null }), POI_RADIUS.signal)
  }
  const hazards: Hazard[] = []
  const kinds: HazardKind[] = [...Array<HazardKind>(asteroids).fill('asteroid'), ...Array<HazardKind>(storms).fill('storm')]
  kinds.forEach((kind) => {
    const r = rng.int(110, 200)
    const at = place(rng, width, height, [...spots, ...hazards], r, 70)
    hazards.push({ kind, x: at.x, y: at.y, r })
  })
  return { width, height, pois, hazards }
}
