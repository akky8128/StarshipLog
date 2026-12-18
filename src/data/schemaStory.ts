import { z } from 'zod'
import { CastSchema, ConditionSchema, EndingSchema, ItemSchema, NoteSchema, PickOptionSchema, PlaceKindSchema, VariantSchema } from './schema'

// シナリオ（主軸の旅）と、道中のイベントの形式

const id = z.string().min(1)

/** 航路の形の1つ：固定の寄港地 */
export const FixedStopSchema = z.strictObject({
  /** 寄港地の名前（start・goal・home など）。場面や条件から { "stop": "goal" } のように指す */
  stop: id,
  system: id,
  place: id,
  /** これを満たすまで、ここから先へ進めない（物語を済ませてから出航させる） */
  leaveWhen: ConditionSchema.optional(),
  /** 進めない時に出る一言 */
  leaveText: z.string().min(1).optional(),
})
export type FixedStop = z.infer<typeof FixedStopSchema>

/** 航路の形の1つ：自由な寄港地の段（stops 段ぶん。候補は周ごとに選ぶ） */
export const FreeStopsSchema = z.strictObject({
  stops: z.number().int().min(1).max(4),
  /** 候補を選ぶ星系。書かなければ、固定の寄港地のない星系から選ぶ */
  systems: z.array(id).min(1).optional(),
})
export type FreeStops = z.infer<typeof FreeStopsSchema>

export const RouteSpecSchema = z.union([FixedStopSchema, FreeStopsSchema])
export type RouteSpec = z.infer<typeof RouteSpecSchema>

export const SLOT_IDS = ['a', 'b', 'c'] as const
export type SlotId = (typeof SLOT_IDS)[number]

/** 物語の場面。固定の寄港地の地図に、物の絵（icon）として置く。 */
export const BeatSchema = z.strictObject({
  id,
  /** 置く寄港地（route の stop） */
  stop: id,
  /** この章のあいだだけ現れる（配列ならそのどれか） */
  chapter: z.union([id, z.array(id).min(1)]),
  scene: id,
  /** 地上の地図に置く物の絵（SITE_ICONS か、その人が待つなら cast の ID）。auto の場面には要らない */
  icon: z.string().min(1).optional(),
  /** 地図の中のどの目印の場所に置くか（既定は a） */
  slot: z.enum(SLOT_IDS).optional(),
  when: ConditionSchema.optional(),
  /** true なら入っただけでは済まない（done 効果で済ませる） */
  keep: z.boolean().optional(),
  /** true なら、降り立つとすぐ始まる（到着の場面）。地図には置かない */
  auto: z.boolean().optional(),
})
export type Beat = z.infer<typeof BeatSchema>

/** 旅の途中の場面。移動して着く前に挟まる。 */
export const TransitSchema = z.strictObject({
  id,
  scene: id,
  /** local：星系の中、jump：星系の間、any：どちらでも（既定は any） */
  leg: z.enum(['local', 'jump', 'any']).optional(),
  when: ConditionSchema.optional(),
  /** 大きいほど優先する */
  priority: z.number().int().optional(),
  /** true なら何度でも起きる（既定は1度だけ） */
  repeat: z.boolean().optional(),
})
export type Transit = z.infer<typeof TransitSchema>

export const ChapterSchema = z.strictObject({ id, goal: z.union([z.string().min(1), z.array(VariantSchema).min(1)]) })

const StartStatsSchema = z.strictObject({
  hp: z.number().int().positive(),
  oxygen: z.number().int().positive(),
  maxOxygen: z.number().int().positive(),
  fuel: z.number().int().nonnegative(),
  maxFuel: z.number().int().positive(),
  money: z.number().int().nonnegative(),
})

export const ScenarioSchema = z.strictObject({
  id,
  name: z.string().min(1).max(12),
  /** 一行のあらすじ（選ぶ時に出す） */
  tagline: z.string().min(1).max(50),
  /** 合う職業 */
  jobs: z.array(id).min(1),
  kind: z.enum(['roundtrip', 'oneway']),
  start: z.strictObject({
    stats: StartStatsSchema,
    scene: id,
    items: z.record(z.string(), z.number().int().positive()).optional(),
    /** 旅の始めに開く日誌の項目 */
    notes: z.array(id).optional(),
  }),
  /** このシナリオだけで抽選する項目 */
  picks: z.record(z.string(), z.array(PickOptionSchema).min(1)).optional(),
  /** シナリオだけの差し込み語。{kin} のように書く */
  words: z.record(z.string().regex(/^[a-z]+$/), z.array(VariantSchema).min(1)).optional(),
  route: z.array(z.union([FixedStopSchema, FreeStopsSchema])).min(2),
  beats: z.array(BeatSchema).min(1),
  transit: z.array(TransitSchema).optional(),
  /** 船内の場面（休む・同乗者と話す・出航する） */
  shipScene: id,
  chapters: z.array(ChapterSchema).min(1),
  cast: z.array(CastSchema).max(3),
  notes: z.array(NoteSchema).optional(),
  endings: z.array(EndingSchema).min(1),
  items: z.array(ItemSchema).optional(),
})
export type Scenario = z.infer<typeof ScenarioSchema>

/** イベントを置ける場所。書いた項目をすべて満たす寄港地に置く。 */
export const WhereSchema = z.strictObject({
  systems: z.array(id).min(1).optional(),
  places: z.array(id).min(1).optional(),
  kinds: z.array(PlaceKindSchema).min(1).optional(),
  /** true なら店のある場所だけ */
  shop: z.boolean().optional(),
})
export type Where = z.infer<typeof WhereSchema>

export const OutcomeSchema = z.strictObject({ id, title: z.string().min(1).max(16) })
export type Outcome = z.infer<typeof OutcomeSchema>

export const GameEventSchema = z.strictObject({
  id,
  name: z.string().min(1).max(12),
  /** 地上の地図に置く物の絵（SITE_ICONS か、cast の ID） */
  icon: z.string().min(1),
  where: WhereSchema,
  /** 入口の場面 */
  scene: id,
  when: ConditionSchema.optional(),
  weight: z.number().positive().optional(),
  /** true なら、降り立つとすぐ始まる（地図に目印を置かない） */
  auto: z.boolean().optional(),
  cast: z.array(CastSchema).max(3),
  notes: z.array(NoteSchema).optional(),
  /** イベントの結び。場面の効果 { "resolve": "<id>" } で選ぶ */
  outcomes: z.array(OutcomeSchema).min(1),
  items: z.array(ItemSchema).optional(),
})
export type GameEvent = z.infer<typeof GameEventSchema>
