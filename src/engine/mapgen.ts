import type { PlaceInfo } from '../data/gameData'
import type { Point } from '../data/schema'
import type { Area, AreaObject } from './area'
import { buildIndoor } from './mapIndoor'
import { chebyshev, everyObjectReachable, keyOf, makeGrid, openness, setCell, spreadOut, toRows, walkDistances, type Grid } from './mapgenKit'
import { buildOutdoor } from './mapOutdoor'
import { createRng, deriveSeed, shuffle, type Rng } from './rng'

/** 地図の作り方ごとの下書き。仕上げ（目印・人・店を置く）は finish で行う。 */
export interface MapLayout {
  readonly grid: Grid
  readonly start: Point
  readonly ship: Point
  /** 作り方が決めた店の場所（null なら仕上げで決める） */
  readonly shop: Point | null
  /** 目印の場所や人を置ける候補のマス */
  readonly spots: readonly Point[]
}

const MAX_TRIES = 24
const SLOT_IDS = ['a', 'b', 'c'] as const
/** 目印の場所や人は、開けた所（周りの8マスのうちこれだけ歩ける所）に置く */
const MIN_OPEN_AROUND = 5

/** 置いた物の隣に別の物を置かない（通り道をふさがないように） */
function apart(p: Point, taken: readonly Point[]): boolean {
  return taken.every((t) => chebyshev(t, p) >= 2)
}

function placePeople(rng: Rng, place: PlaceInfo, candidates: readonly Point[], dist: ReadonlyMap<string, number>, taken: readonly Point[]): AreaObject[] | null {
  const near = shuffle(
    rng,
    candidates.filter((c) => (dist.get(keyOf(c.x, c.y)) ?? 0) >= 3),
  ).sort((a, b) => (dist.get(keyOf(a.x, a.y)) ?? 0) - (dist.get(keyOf(b.x, b.y)) ?? 0))
  const placed: AreaObject[] = []
  for (const person of place.people ?? []) {
    const spot = near.find((c) => apart(c, [...taken, ...placed]) && rng.next() < 0.5) ?? near.find((c) => apart(c, [...taken, ...placed]))
    if (!spot) return null
    placed.push({ id: person.id, x: spot.x, y: spot.y, ...(person.icon ? { icon: person.icon } : {}), kind: person.kind, scene: person.scene, ...(person.when ? { when: person.when } : {}), ...(person.look ? { look: person.look } : {}) })
  }
  return placed
}

function finish(layout: MapLayout, place: PlaceInfo, rng: Rng): Area | null {
  const { grid, start, ship } = layout
  const needsShop = (place.shop ?? []).length > 0
  const dist = walkDistances(grid, start, new Set([keyOf(ship.x, ship.y)]))
  const candidates = layout.spots.filter((p) => dist.has(keyOf(p.x, p.y)) && openness(grid, p.x, p.y) >= MIN_OPEN_AROUND && apart(p, [start, ship]))
  const shop = needsShop ? (layout.shop ?? [...candidates].sort((a, b) => (dist.get(keyOf(a.x, a.y)) ?? 0) - (dist.get(keyOf(b.x, b.y)) ?? 0))[0] ?? null) : null
  if (needsShop && !shop) return null
  const fixed = shop ? [ship, shop] : [ship]
  const slots = spreadOut(rng, candidates.filter((c) => apart(c, fixed)), dist, SLOT_IDS.length)
  if (slots.length < SLOT_IDS.length) return null
  const people = placePeople(rng, place, candidates, dist, [start, ...fixed, ...slots])
  if (!people || !everyObjectReachable(grid, start, [...fixed, ...slots, ...people])) return null
  const objects: AreaObject[] = [
    { id: 'ship', x: ship.x, y: ship.y, kind: 'ship', scene: null },
    ...(shop ? [{ id: 'shop', x: shop.x, y: shop.y, kind: 'shop' as const, scene: null }] : []),
    ...people,
  ]
  const slotOf = (i: number) => ({ ...(slots[i] as Point), name: place.spots[i] as string })
  return {
    id: place.id,
    name: place.name,
    kind: place.kind,
    rows: toRows(grid),
    start,
    objects,
    slots: { a: slotOf(0), b: slotOf(1), c: slotOf(2) },
    theme: place.map.theme,
    look: place.look,
    ...(place.map.hazard ? { hazard: place.map.hazard } : {}),
    safeAll: place.map.style === 'indoor' && place.map.air,
  }
}

/** 作り直しても地図ができない時の、壁に囲まれただけの広場 */
function fallback(place: PlaceInfo): MapLayout {
  const w = 20
  const h = 11
  const grid = makeGrid(w, h, '#')
  const floor = place.map.style === 'indoor' && place.map.air ? '=' : '.'
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) setCell(grid, x, y, floor)
  const spots: Point[] = []
  for (let y = 1; y < h - 1; y++) for (let x = 4; x < w - 1; x++) spots.push({ x, y })
  return { grid, start: { x: 2, y: 5 }, ship: { x: 1, y: 5 }, shop: null, spots }
}

/** 場所の作り方から、地上の地図を自動で作る。同じシードなら同じ地図になる。 */
export function generateArea(place: PlaceInfo, seed: number): Area {
  for (let attempt = 0; attempt < MAX_TRIES; attempt++) {
    const rng = createRng(deriveSeed(seed, attempt))
    const layout = place.map.style === 'indoor' ? buildIndoor(rng, place) : buildOutdoor(rng, place)
    const area = layout ? finish(layout, place, rng) : null
    if (area) return area
  }
  // 広場にも人を置ききれなければ、人を置かずに広場だけを作る（降りられないよりはよい）
  const area = finish(fallback(place), place, createRng(seed)) ?? finish(fallback(place), { ...place, people: [] }, createRng(seed))
  if (!area) throw new Error(`地図を作れません: ${place.id}`)
  return area
}
