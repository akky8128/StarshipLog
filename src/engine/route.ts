import type { GameData, PlaceInfo } from '../data/gameData'
import type { FixedStop, FreeStops, GameEvent, Scenario, Where } from '../data/schemaStory'
import type { RouteHazard } from '../data/schemaWorld'
import { shuffle, type Rng } from './rng'
import type { Route, RouteNode, RunState } from './state'

// 航路図を作る。シナリオの航路の形（固定の寄港地と自由な寄港地の段）から、周ごとに候補を選んで並べる。

const LETTERS = 'abcdefgh'

export function edgeKey(from: string, to: string): string {
  return `${from}>${to}`
}

const isFixed = (spec: FixedStop | FreeStops): spec is FixedStop => 'stop' in spec

/** 自由な寄港地の候補になる場所 */
/** 自由な段に置ける場所の候補（固定の寄港地の星系は、systems を書かなければ外す） */
export function freePool(spec: FreeStops, scenario: Scenario, data: GameData, used: ReadonlySet<string>): PlaceInfo[] {
  const fixedSystems = new Set(scenario.route.filter(isFixed).map((s) => s.system))
  const systems = spec.systems ?? Object.keys(data.systems).filter((id) => !fixedSystems.has(id))
  return Object.values(data.places)
    .filter((p) => systems.includes(p.system) && p.stopover !== false && !used.has(p.id))
    .sort((a, b) => a.id.localeCompare(b.id))
}

/** イベントをその場所に置けるか */
export function fits(where: Where, place: PlaceInfo): boolean {
  if (where.systems && !where.systems.includes(place.system)) return false
  if (where.places && !where.places.includes(place.id)) return false
  if (where.kinds && !where.kinds.includes(place.kind)) return false
  if (where.shop && (place.shop ?? []).length === 0) return false
  return true
}

const isSpecific = (e: GameEvent) => e.where.systems !== undefined || e.where.places !== undefined

function weighted<T extends { weight?: number }>(rng: Rng, items: readonly T[]): T {
  const total = items.reduce((sum, e) => sum + (e.weight ?? 1), 0)
  let roll = rng.next() * total
  return items.find((e) => (roll -= e.weight ?? 1) < 0) ?? (items[items.length - 1] as T)
}

/** 寄港地にイベントを1つ選ぶ。星系専用のイベントを優先し、1周で同じイベントは1度だけ。 */
function chooseEvent(rng: Rng, place: PlaceInfo, data: GameData, used: ReadonlySet<string>): string | null {
  const open = Object.values(data.events)
    .filter((e) => !used.has(e.id) && fits(e.where, place))
    .sort((a, b) => a.id.localeCompare(b.id))
  if (open.length === 0) return null
  const specific = open.filter(isSpecific)
  return weighted(rng, specific.length > 0 ? specific : open).id
}

/**
 * この段で選べる場所の数の上限。後の段が min か所を選べるように、この段の候補からも残しておく。
 * 後の段の候補のうち、この段の候補に無い場所で足りる分は残さなくてよい。
 */
export function layerCap(pool: readonly PlaceInfo[], later: readonly FreeStops[], scenario: Scenario, data: GameData, used: ReadonlySet<string>): number {
  const here = new Set(pool.map((p) => p.id))
  const reserve = later.reduce((sum, spec) => {
    const outside = freePool(spec, scenario, data, used).filter((p) => !here.has(p.id)).length
    return sum + Math.max(0, data.world.branches.min - outside)
  }, 0)
  return Math.min(data.world.branches.max, Math.max(1, pool.length - reserve))
}

function freeLayer(rng: Rng, layer: number, pool: readonly PlaceInfo[], cap: number, data: GameData): PlaceInfo[] {
  const { min, max } = data.world.branches
  const count = Math.min(pool.length, cap, rng.int(min, Math.max(min, max)))
  if (count === 0) throw new Error(`航路の段 ${layer} に置ける場所がありません`)
  return shuffle(rng, pool).slice(0, count)
}

/** 航路の自由な段を、1段ずつの並びにする（stops: 2 なら同じ指定が2段） */
export function freeSpecs(scenario: Scenario): FreeStops[] {
  return scenario.route.flatMap((spec) => (isFixed(spec) ? [] : Array.from({ length: spec.stops }, () => spec)))
}

function buildNodes(rng: Rng, scenario: Scenario, data: GameData): RouteNode[] {
  const usedPlaces = new Set(scenario.route.filter(isFixed).map((s) => s.place))
  const usedEvents = new Set<string>()
  const nodes: RouteNode[] = []
  const free = freeSpecs(scenario)
  let freeIndex = 0
  let layer = 0
  scenario.route.forEach((spec) => {
    if (isFixed(spec)) {
      const place = data.places[spec.place]
      if (!place) throw new Error(`固定の寄港地の場所がありません: ${spec.place}`)
      nodes.push({ id: `n${layer}a`, layer, system: spec.system, place: spec.place, kind: place.kind, stop: spec.stop, event: null })
      layer++
      return
    }
    for (let i = 0; i < spec.stops; i++) {
      freeIndex++
      const pool = freePool(spec, scenario, data, usedPlaces)
      const cap = layerCap(pool, free.slice(freeIndex), scenario, data, usedPlaces)
      freeLayer(rng, layer, pool, cap, data).forEach((place, j) => {
        usedPlaces.add(place.id)
        const event = chooseEvent(rng, place, data, usedEvents)
        if (event) usedEvents.add(event)
        nodes.push({ id: `n${layer}${LETTERS[j]}`, layer, system: place.system, place: place.id, kind: place.kind, stop: null, event })
      })
      layer++
    }
  })
  return nodes
}

function buildHazards(rng: Rng, nodes: readonly RouteNode[], data: GameData): Record<string, string> {
  const hazards: Record<string, string> = {}
  nodes.forEach((from) => {
    nodes
      .filter((to) => to.layer === from.layer + 1)
      .forEach((to) => {
        if (rng.next() < data.world.hazardChance) hazards[edgeKey(from.id, to.id)] = weighted<RouteHazard>(rng, data.world.hazards).id
      })
  })
  return hazards
}

export function createRoute(rng: Rng, scenario: Scenario, data: GameData): Route {
  const nodes = buildNodes(rng, scenario, data)
  return { nodes, hazards: buildHazards(rng, nodes, data) }
}

/** 航路図の段の数 */
export function layerCount(route: Route): number {
  return Math.max(0, ...route.nodes.map((n) => n.layer)) + 1
}

export function nodeById(route: Route, id: string): RouteNode | undefined {
  return route.nodes.find((n) => n.id === id)
}

/** 次の段の寄港地（最後の段なら空） */
/** 寄港地（省けば今いる寄港地）の場所 */
export function nodePlace(state: RunState, data: GameData, nodeId: string = state.node): PlaceInfo | null {
  const node = nodeById(state.setup.route, nodeId)
  return node ? (data.places[node.place] ?? null) : null
}

export function nextNodes(route: Route, from: string): RouteNode[] {
  const node = nodeById(route, from)
  return node ? route.nodes.filter((n) => n.layer === node.layer + 1) : []
}
