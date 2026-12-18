import { z } from 'zod'
import { OUTFITS, type GameData } from '../data/schema'
import { currentArea } from './area'
import { visibleObjects } from './map'
import { pickOptions } from './picks'
import { EMPTY_RECORDS, type Records } from './records'
import type { RunState } from './state'
import { isWalkable } from './tiles'

// 第3版の保存。第2版の保存は形が違うので、別の場所に置いて読まない。
export const RUN_KEY = 'starship-log/run/v3'
export const BROKEN_RUN_KEY = 'starship-log/run/v3.broken'
export const RECORDS_KEY = 'starship-log/records/v3'

/** localStorage と同じ形の保存先（テストでは差し替える） */
export interface KeyValueStore {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

const int = z.number().int()
const str = z.string()
const PLACE = z.enum(['planet', 'station', 'wreck'])

const ModeSchema = z.union([
  z.object({ kind: z.literal('explore') }),
  z.object({ kind: z.literal('route') }),
  z.object({ kind: z.literal('scene'), scene: str }),
  z.object({ kind: z.literal('shop') }),
  z.object({ kind: z.literal('ending'), ending: str }),
])

const NodeSchema = z.object({
  id: str,
  layer: int.nonnegative(),
  system: str,
  place: str,
  kind: PLACE,
  stop: str.nullable(),
  event: str.nullable(),
})

const LogEntrySchema = z.object({
  text: str,
  choice: str.nullable(),
  quote: str.nullable(),
  place: z.enum(['planet', 'station', 'wreck', 'space']).nullable(),
  area: str.nullable(),
  side: z.boolean(),
})

const RunStateSchema = z.object({
  version: z.literal(4),
  seed: int,
  nonce: int,
  playerName: str.min(1),
  setup: z.object({
    job: str,
    scenario: str,
    picks: z.record(str, str),
    shipName: str,
    route: z.object({ nodes: z.array(NodeSchema).min(1), hazards: z.record(str, str) }),
    fuelPrice: int.positive(),
    // 服装を選べるようになる前の保存は、宇宙服として読む
    outfit: z.enum(OUTFITS).default('suit'),
  }),
  chapter: str,
  node: str,
  landed: z.boolean(),
  arriving: z.boolean(),
  x: int,
  y: int,
  stats: z.object({ hp: int, maxHp: int, oxygen: int, maxOxygen: int, fuel: int, maxFuel: int, money: int }),
  items: z.record(str, int),
  flags: z.record(str, z.boolean()),
  counters: z.record(str, int),
  clock: z.object({ ship: int.nonnegative(), home: int.nonnegative() }),
  notes: z.array(str),
  resolved: z.record(str, str),
  visited: z.array(str),
  met: z.array(str),
  left: z.array(str),
  seen: z.array(str),
  log: z.array(LogEntrySchema),
  mode: ModeSchema,
  steps: int,
  message: str.nullable(),
})

const RecordsSchema = z.object({
  version: z.literal(3),
  runs: int,
  endings: z.record(str, int),
  scenarios: z.array(str),
  outcomes: z.array(str),
  systems: z.array(str),
  // 第3版の最初の記録には、降り立った場所と服装が無い
  places: z.array(str).default([]),
  outfit: z.enum(OUTFITS).optional(),
  recent: z.array(z.object({ name: str, scenario: str, job: str, ending: str, date: str })),
})

function readJson(store: KeyValueStore, key: string): unknown {
  const raw = store.getItem(key)
  if (raw === null) return null
  try {
    return JSON.parse(raw) as unknown
  } catch {
    return undefined
  }
}

/** 航路図の寄港地・イベントが今のゲームデータにあり、通った寄港地と危険な航路が航路図の中を指しているか */
function routeFits(run: RunState, data: GameData): boolean {
  const { nodes, hazards } = run.setup.route
  const ids = new Set(nodes.map((n) => n.id))
  if (!ids.has(run.node) || !run.visited.every((id) => ids.has(id))) return false
  if (!nodes.every((n) => data.places[n.place] && data.systems[n.system] && (n.event === null || data.events[n.event]))) return false
  if (!Object.keys(hazards).every((key) => key.split('>').every((id) => ids.has(id)))) return false
  return Object.values(hazards).every((h) => data.world.hazards.some((w) => w.id === h))
}

/** 地上を歩く遊び方なら地上に、航路図なら宇宙にいるはず */
function modeFits(run: RunState): boolean {
  if (run.mode.kind === 'explore') return run.landed
  if (run.mode.kind === 'route') return !run.landed
  return true
}

/** 地図の作り方が変わって立っている所が歩けなくなっていたら、降り立った所へ戻す */
function standOnMap(run: RunState, data: GameData): RunState {
  const area = currentArea(run, data)
  if (!area) return run
  const blocked = visibleObjects(run, data).some((o) => o.x === run.x && o.y === run.y)
  return isWalkable(area.rows, run.x, run.y) && !blocked ? run : { ...run, x: area.start.x, y: area.start.y }
}

/** 今のゲームデータで続きを遊べるか（シナリオ・場面・場所・抽選項目が消えていないか） */
function fitsData(run: RunState, data: GameData): boolean {
  const scenario = data.scenarios[run.setup.scenario]
  if (!scenario || !data.world.jobs.some((j) => j.id === run.setup.job)) return false
  const options = pickOptions(data, scenario.id)
  const picksOk = Object.entries(run.setup.picks).every(([k, v]) => options[k]?.some((o) => o.id === v) ?? false)
  if (!picksOk || !scenario.chapters.some((c) => c.id === run.chapter)) return false
  if (!routeFits(run, data) || !modeFits(run)) return false
  if (run.mode.kind === 'scene' && !data.scenes[run.mode.scene]) return false
  if (run.mode.kind === 'ending' && !data.endings[run.mode.ending]) return false
  return true
}

export type LoadResult =
  | { readonly status: 'none' }
  | { readonly status: 'ok'; readonly run: RunState }
  | { readonly status: 'broken' }

export function loadRun(store: KeyValueStore, data: GameData): LoadResult {
  const raw = readJson(store, RUN_KEY)
  if (raw === null) return { status: 'none' }
  const parsed = RunStateSchema.safeParse(raw)
  if (!parsed.success) return { status: 'broken' }
  const run = parsed.data as RunState
  return fitsData(run, data) ? { status: 'ok', run: standOnMap(run, data) } : { status: 'broken' }
}

export function saveRun(store: KeyValueStore, run: RunState): void {
  store.setItem(RUN_KEY, JSON.stringify(run))
}

export function clearRun(store: KeyValueStore): void {
  store.removeItem(RUN_KEY)
}

/** 読めなくなった保存を、控え（BROKEN_RUN_KEY）に移してから消す */
export function discardBrokenRun(store: KeyValueStore): void {
  const raw = store.getItem(RUN_KEY)
  if (raw !== null) store.setItem(BROKEN_RUN_KEY, raw)
  clearRun(store)
}

export function loadRecords(store: KeyValueStore): Records {
  const parsed = RecordsSchema.safeParse(readJson(store, RECORDS_KEY))
  return parsed.success ? parsed.data : EMPTY_RECORDS
}

export function saveRecords(store: KeyValueStore, records: Records): void {
  store.setItem(RECORDS_KEY, JSON.stringify(records))
}
