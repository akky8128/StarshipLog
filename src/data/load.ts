import { z } from 'zod'
import type { GameData, OutcomeInfo, PlaceInfo } from './gameData'
import { ItemSchema, SceneSchema, type Note, type Scene } from './schema'
import { GameEventSchema, ScenarioSchema, type GameEvent, type Scenario } from './schemaStory'
import { StarSystemSchema, WorldSchema, type StarSystem } from './schemaWorld'

/** シナリオ・イベント1つ分の生のJSON（定義と場面のファイル） */
export interface RawStory {
  readonly def: unknown
  readonly scenes: readonly unknown[]
}

export interface RawGameData {
  readonly world: unknown
  readonly items: unknown
  readonly systems: readonly unknown[]
  /** どのシナリオでも使う場面（回り道、場所にいる人など） */
  readonly shared: readonly unknown[]
  readonly scenarios: readonly RawStory[]
  readonly events: readonly RawStory[]
}

function byId<T extends { id: string }>(list: readonly T[], label: string): Record<string, T> {
  const result: Record<string, T> = {}
  list.forEach((entry) => {
    if (result[entry.id]) throw new Error(`${label}のIDが重複しています: ${entry.id}`)
    result[entry.id] = entry
  })
  return result
}

function parse<T>(schema: z.ZodType<T>, value: unknown, label: string): T {
  const result = schema.safeParse(value)
  if (!result.success) {
    throw new Error(`${label}の形式が正しくありません:\n${z.prettifyError(result.error)}`)
  }
  return result.data
}

function parseScenes(files: readonly unknown[], label: string): Scene[] {
  return files.flatMap((file, i) => parse(z.array(SceneSchema), file, `${label}の場面ファイル${i + 1}`))
}

/** シナリオ・イベントの場面は「そのID_」で始める（どの物語の場面かを見分けるため） */
function ownScenes(raw: RawStory, ownerId: string, label: string): Scene[] {
  const scenes = parseScenes(raw.scenes, label)
  const stray = scenes.find((s) => !s.id.startsWith(`${ownerId}_`))
  if (stray) throw new Error(`${label} の場面 ${stray.id} は「${ownerId}_」で始めてください`)
  return scenes
}

function placesOf(systems: readonly StarSystem[]): PlaceInfo[] {
  return systems.flatMap((s) => s.places.map((p) => ({ ...p, system: s.id })))
}

function outcomesOf(events: readonly GameEvent[]): OutcomeInfo[] {
  return events.flatMap((e) => e.outcomes.map((o) => ({ ...o, event: e.id })))
}

function notesOf(world: GameData['world'], systems: readonly StarSystem[], scenarios: readonly Scenario[], events: readonly GameEvent[]): Note[] {
  return [
    ...world.notes,
    ...systems.flatMap((s) => [s.note, ...(s.notes ?? [])]),
    ...scenarios.flatMap((s) => s.notes ?? []),
    ...events.flatMap((e) => e.notes ?? []),
  ]
}

/** 生のJSONを検証して、ゲームで使える形にまとめる */
export function buildGameData(raw: RawGameData): GameData {
  const world = parse(WorldSchema, raw.world, '世界設定')
  const systems = raw.systems.map((s, i) => parse(StarSystemSchema, s, `星系${i + 1}`))
  const scenarios = raw.scenarios.map((s, i) => ({ raw: s, def: parse(ScenarioSchema, s.def, `シナリオ${i + 1}`) }))
  const events = raw.events.map((s, i) => ({ raw: s, def: parse(GameEventSchema, s.def, `イベント${i + 1}`) }))
  const scenes = [
    ...parseScenes(raw.shared, '共通'),
    ...scenarios.flatMap(({ raw: r, def }) => ownScenes(r, def.id, `シナリオ ${def.id}`)),
    ...events.flatMap(({ raw: r, def }) => ownScenes(r, def.id, `イベント ${def.id}`)),
  ]
  const scenarioDefs = scenarios.map((s) => s.def)
  const eventDefs = events.map((e) => e.def)
  const items = [
    ...parse(z.array(ItemSchema), raw.items, '道具'),
    ...scenarioDefs.flatMap((s) => s.items ?? []),
    ...eventDefs.flatMap((e) => e.items ?? []),
  ]
  return {
    world,
    items: byId(items, '道具'),
    systems: byId(systems, '星系'),
    places: byId(placesOf(systems), '場所'),
    scenarios: byId(scenarioDefs, 'シナリオ'),
    events: byId(eventDefs, 'イベント'),
    scenes: byId(scenes, '場面'),
    endings: byId([...world.endings, ...scenarioDefs.flatMap((s) => s.endings)], '結末'),
    outcomes: byId(outcomesOf(eventDefs), 'イベントの結び'),
    notes: byId(notesOf(world, systems, scenarioDefs, eventDefs), '日誌の項目'),
  }
}
