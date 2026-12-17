import { z } from 'zod'
import type { GameData, Story } from '../data/schema'
import { trimLog } from './logbook'
import { pickOptions } from './picks'
import { activeBeats } from './placement'
import { historyFuelPrice } from './run'
import { EMPTY_RECORDS, type Records } from './records'
import type { LogEntry, RunState } from './state'

export const RUN_KEY = 'space-text-rpg/run/v2'
export const BROKEN_RUN_KEY = 'space-text-rpg/run/v2.broken'
export const RECORDS_KEY = 'space-text-rpg/records/v2'

/** localStorage と同じ形の保存先（テストでは差し替える） */
export interface KeyValueStore {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

const int = z.number().int()
const num = z.number().finite()

const ModeSchema = z.union([
  z.object({ kind: z.literal('explore') }),
  z.object({ kind: z.literal('space') }),
  z.object({ kind: z.literal('scene'), scene: z.string() }),
  z.object({ kind: z.literal('shop') }),
  z.object({ kind: z.literal('ending'), ending: z.string() }),
])

const PoiSchema = z.object({
  id: z.string(),
  kind: z.enum(['planet', 'station', 'wreck', 'signal']),
  x: num,
  y: num,
  r: num,
  name: z.string(),
  area: z.string().nullable(),
})

const LogEntrySchema = z.object({
  text: z.string(),
  choice: z.string().nullable(),
  quote: z.string().nullable(),
  place: z.enum(['planet', 'station', 'wreck', 'signal', 'space']).nullable(),
  area: z.string().nullable(),
  side: z.boolean(),
})

/** 第2版の初めの保存（記録が文字列だけ、見た場面・去った人物なし）も読めるようにする */
const RunStateSchema = z.object({
  version: z.union([z.literal(2), z.literal(3)]),
  seed: int,
  nonce: int,
  playerName: z.string().min(1),
  setup: z.object({
    story: z.string(),
    picks: z.record(z.string(), z.string()),
    companionName: z.string(),
    shipName: z.string(),
    sector: z.object({
      width: num,
      height: num,
      pois: z.array(PoiSchema),
      hazards: z.array(z.object({ kind: z.enum(['asteroid', 'storm']), x: num, y: num, r: num })),
    }),
    startPoi: z.string(),
    beats: z.record(z.string(), z.object({ poi: z.string(), slot: z.enum(['a', 'b', 'c']).nullable() })),
    /** 燃料の値段（前の保存には無いので、読み込む時に歴史から補う） */
    fuelPrice: num.optional(),
  }),
  chapter: z.string(),
  poi: z.string().nullable(),
  area: z.string(),
  x: int,
  y: int,
  ship: z.object({ x: num, y: num, vx: num, vy: num, angle: num }),
  stats: z.object({ hp: int, maxHp: int, oxygen: int, maxOxygen: int, fuel: int, maxFuel: int, money: int }),
  items: z.record(z.string(), int),
  flags: z.record(z.string(), z.boolean()),
  counters: z.record(z.string(), int),
  learned: z.array(z.string()),
  discovered: z.array(z.string()),
  met: z.array(z.string()),
  left: z.array(z.string()).default([]),
  seen: z.array(z.string()).default([]),
  log: z.array(z.union([z.string(), LogEntrySchema])),
  mode: ModeSchema,
  steps: int,
  fuelAcc: num,
  hurtAcc: num,
  message: z.string().nullable(),
})

const RecordsSchema = z.object({
  version: z.literal(2),
  runs: int,
  endings: z.record(z.string(), int),
  stories: z.array(z.string()),
  learned: z.array(z.string()),
  aliens: z.array(z.string()),
  histories: z.array(z.string()),
  recent: z.array(z.object({ name: z.string(), story: z.string(), ending: z.string(), date: z.string() })),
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

/**
 * 物語の場面の置き場所が、今の物語と星域に合っているか。
 * 置かれた場面が物語にあり、出番がありうる場面がすべて置かれ、置き場所と今いる場所が星域にある。
 */
function beatsFit(run: RunState, story: Story): boolean {
  const pois = new Set(run.setup.sector.pois.map((p) => p.id))
  const placed = Object.entries(run.setup.beats)
  if (!placed.every(([id, b]) => story.beats.some((s) => s.id === id) && pois.has(b.poi))) return false
  if (!activeBeats(story, run.setup.picks).every((b) => run.setup.beats[b.id] !== undefined)) return false
  return run.poi === null || pois.has(run.poi)
}

/** 今のゲームデータで続きを遊べるか（物語・場面・地図・抽選項目が消えていないか） */
function fitsData(run: RunState, data: GameData): boolean {
  const story = data.stories[run.setup.story]
  if (!story) return false
  const options = pickOptions(data, story.id)
  const picksOk = Object.entries(run.setup.picks).every(([k, v]) => options[k]?.some((o) => o.id === v) ?? false)
  if (!picksOk || !story.chapters.some((c) => c.id === run.chapter)) return false
  if (!data.areas[run.area]) return false
  if (!run.setup.sector.pois.every((p) => p.area === null || data.areas[p.area])) return false
  if (!beatsFit(run, story)) return false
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
  const log: LogEntry[] = parsed.data.log.map((l) =>
    typeof l === 'string' ? { text: l, choice: null, quote: null, place: null, area: null, side: false } : l,
  )
  const base = parsed.data as Omit<RunState, 'version' | 'log' | 'setup'> & { setup: Omit<RunState['setup'], 'fuelPrice'> & { fuelPrice?: number } }
  const fuelPrice = base.setup.fuelPrice ?? historyFuelPrice(data, base.setup.picks['history'])
  const run: RunState = { ...base, setup: { ...base.setup, fuelPrice }, version: 3, log: trimLog(log) }
  return fitsData(run, data) ? { status: 'ok', run } : { status: 'broken' }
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
