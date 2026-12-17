import { z } from 'zod'

// ゲームデータの形式。AIで大量に生成したデータも、この形式に合わないものは読み込まない。

export const STAT_KEYS = ['hp', 'money', 'oxygen', 'fuel'] as const
export const StatKeySchema = z.enum(STAT_KEYS)
export type StatKey = z.infer<typeof StatKeySchema>

/** 宇宙に浮かぶ場所の種類。signal 以外は降りて歩ける地図を持つ。 */
export const POI_KINDS = ['planet', 'station', 'wreck', 'signal'] as const
export const PoiKindSchema = z.enum(POI_KINDS)
export type PoiKind = z.infer<typeof PoiKindSchema>

/** 周の始めに全物語共通で抽選する項目 */
export const GLOBAL_PICKS = ['history', 'alien', 'persona'] as const

export type Condition =
  | { flag: string; is?: boolean }
  | { counter: string; gte?: number; lte?: number }
  | { item: string; has?: boolean }
  | { stat: StatKey; gte?: number; lte?: number }
  | { pick: string; is: string }
  | { chapter: string }
  | { place: PoiKind }
  | { area: string }
  | { docked: boolean }
  | { met: string }
  /** その場面を（選択肢を選んで）抜けたことがあるか */
  | { seen: string; is?: boolean }
  /** 人物が一行から去っているか */
  | { left: string }
  /** お金がこの周の燃料1回分の値段に届くか */
  | { afford: 'fuel'; is?: boolean }
  | { all: Condition[] }
  | { any: Condition[] }
  | { not: Condition }

export const ConditionSchema: z.ZodType<Condition> = z.lazy(() =>
  z.union([
    z.strictObject({ flag: z.string(), is: z.boolean().optional() }),
    z.strictObject({ counter: z.string(), gte: z.number().optional(), lte: z.number().optional() }),
    z.strictObject({ item: z.string(), has: z.boolean().optional() }),
    z.strictObject({ stat: StatKeySchema, gte: z.number().optional(), lte: z.number().optional() }),
    z.strictObject({ pick: z.string(), is: z.string() }),
    z.strictObject({ chapter: z.string() }),
    z.strictObject({ place: PoiKindSchema }),
    z.strictObject({ area: z.string() }),
    z.strictObject({ docked: z.boolean() }),
    z.strictObject({ met: z.string() }),
    z.strictObject({ seen: z.string(), is: z.boolean().optional() }),
    z.strictObject({ left: z.string() }),
    z.strictObject({ afford: z.literal('fuel'), is: z.boolean().optional() }),
    z.strictObject({ all: z.array(ConditionSchema) }),
    z.strictObject({ any: z.array(ConditionSchema) }),
    z.strictObject({ not: ConditionSchema }),
  ]),
)

export const EVENT_SITES = ['signal', 'land', 'ship'] as const
export const EventSiteSchema = z.enum(EVENT_SITES)
export type EventSite = z.infer<typeof EventSiteSchema>

export type Effect =
  | { flag: string; value?: boolean }
  /** 数を足す。min / max で上下限をつけられる */
  | { counter: string; add: number; min?: number; max?: number }
  | { stat: StatKey; add: number }
  | { give: string; n?: number }
  | { take: string; n?: number }
  /** 異星の存在を図鑑に載せる */
  | { discover: string }
  /** 抽選された項目（正体など）が判明したことを記録に残す */
  | { learn: string }
  | { ending: string }
  | { chapter: string }
  /** 物語の場面（beat）を済んだことにする */
  | { done: string }
  /** 結末で振り返る「鍵となった選択」。quote を書くと、回想で添える一文を指定できる */
  | { log: string; quote?: string }
  /** 人物と出会った（結末で後日談が出る） */
  | { meet: string }
  /** 人物が一行から去る／戻る */
  | { leave: string }
  | { rejoin: string }
  /** 船で宇宙へ飛び立つ */
  | { launch: true }
  /** ある場面（beat）が置かれた場所へ移る（連行される、送り届けられる等） */
  | { land: string }
  /** 出来事を引いてその場面へ移る。引けなければ else の場面へ */
  | { event: EventSite; else: string }
  /** 店を開く */
  | { shop: true }
  /** 別の場面へ移る（条件つきの効果と組み合わせて使う） */
  | { goto: string }
  /** 条件で効果を分ける */
  | { if: Condition; then: Effect[]; else?: Effect[] }
  /** 運で効果を分ける（chance は成功する確率 0〜1） */
  | { chance: number; then: Effect[]; else?: Effect[] }

const id = z.string().min(1)
/** 絵に使う色。#rgb か #rrggbb */
const HEX_COLOR = z.string().regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, '色は #rgb か #rrggbb で書いてください')
export const EffectSchema: z.ZodType<Effect> = z.lazy(() =>
  z.union([
    z.strictObject({ flag: id, value: z.boolean().optional() }),
    z.strictObject({ counter: id, add: z.number().int(), min: z.number().int().optional(), max: z.number().int().optional() }),
    z.strictObject({ stat: StatKeySchema, add: z.number().int() }),
    z.strictObject({ give: id, n: z.number().int().positive().optional() }),
    z.strictObject({ take: id, n: z.number().int().positive().optional() }),
    z.strictObject({ discover: id }),
    z.strictObject({ learn: id }),
    z.strictObject({ ending: id }),
    z.strictObject({ chapter: id }),
    z.strictObject({ done: id }),
    z.strictObject({ log: id, quote: z.string().min(1).optional() }),
    z.strictObject({ meet: id }),
    z.strictObject({ leave: id }),
    z.strictObject({ rejoin: id }),
    z.strictObject({ launch: z.literal(true) }),
    z.strictObject({ land: id }),
    z.strictObject({ event: EventSiteSchema, else: id }),
    z.strictObject({ shop: z.literal(true) }),
    z.strictObject({ goto: id }),
    z.strictObject({ if: ConditionSchema, then: z.array(EffectSchema), else: z.array(EffectSchema).optional() }),
    z.strictObject({ chance: z.number().min(0).max(1), then: z.array(EffectSchema), else: z.array(EffectSchema).optional() }),
  ]),
)

/** 効果の中に入れ子になった効果（if / chance の then・else）も含めて、すべて並べる */
export function flattenEffects(effects: readonly Effect[] | undefined): Effect[] {
  return (effects ?? []).flatMap((e) => ('then' in e ? [e, ...flattenEffects(e.then), ...flattenEffects(e.else)] : [e]))
}

/** 文章の1ページ。全角50文字まで。who を書くと話し手の名前が出る。 */
export const SegmentSchema = z.strictObject({
  t: z.string().min(1),
  who: z.string().optional(),
  when: ConditionSchema.optional(),
})
export type Segment = z.infer<typeof SegmentSchema>

/** 条件つきの言い回し。条件に合う最初の候補が使われる。 */
export const VariantSchema = z.strictObject({ t: z.string().min(1), when: ConditionSchema.optional() })
export type Variant = z.infer<typeof VariantSchema>

export const ChoiceSchema = z.strictObject({
  label: z.string().min(1),
  /** 満たさないと選択肢そのものが出ない */
  when: ConditionSchema.optional(),
  /** 満たさないと選択肢は見えるが選べない（お金が足りない等） */
  require: ConditionSchema.optional(),
  effects: z.array(EffectSchema).optional(),
  next: z.string().optional(),
})
export type Choice = z.infer<typeof ChoiceSchema>

export const SceneSchema = z.strictObject({
  id: z.string().min(1),
  /** 別の場面や地上・宇宙からこの場面に入った時に起きる効果（記録の効果だけ。場面や場所は動かさない） */
  enter: z.array(EffectSchema).optional(),
  text: z.array(SegmentSchema).min(1),
  choices: z.array(ChoiceSchema).min(1),
})
export type Scene = z.infer<typeof SceneSchema>

const PointSchema = z.strictObject({ x: z.number().int().nonnegative(), y: z.number().int().nonnegative() })
export type Point = z.infer<typeof PointSchema>

export const OBJECT_KINDS = ['npc', 'thing', 'shop', 'ship'] as const
export const MapObjectSchema = z.strictObject({
  id: z.string(),
  x: z.number().int().nonnegative(),
  y: z.number().int().nonnegative(),
  glyph: z.string().min(1),
  kind: z.enum(OBJECT_KINDS),
  scene: z.string().optional(),
  when: ConditionSchema.optional(),
})
export type MapObject = z.infer<typeof MapObjectSchema>

export const SLOT_IDS = ['a', 'b', 'c'] as const
export type SlotId = (typeof SLOT_IDS)[number]
const SlotSchema = z.strictObject({
  x: z.number().int().nonnegative(),
  y: z.number().int().nonnegative(),
  name: z.string().min(1),
})
export type Slot = z.infer<typeof SlotSchema>

export const AreaSchema = z.strictObject({
  id: z.string().min(1),
  name: z.string().min(1),
  kind: z.enum(['planet', 'station', 'wreck']),
  theme: z.string(),
  /** 宇宙での見た目（惑星の色など） */
  look: z.strictObject({ color: HEX_COLOR, accent: HEX_COLOR }),
  rows: z.array(z.string()).min(1),
  start: PointSchema,
  safeAll: z.boolean().optional(),
  hazard: z.strictObject({ name: z.string(), damage: z.number().int().positive() }).optional(),
  objects: z.array(MapObjectSchema),
  slots: z.strictObject({ a: SlotSchema, b: SlotSchema, c: SlotSchema }),
  shop: z.array(z.string()).optional(),
  arrival: z.array(SegmentSchema).optional(),
})
export type Area = z.infer<typeof AreaSchema>

const NamedSchema = z.strictObject({ id: z.string().min(1), name: z.string().min(1) })
const PickOptionSchema = NamedSchema.extend({ desc: z.string().optional() })
export type PickOption = z.infer<typeof PickOptionSchema>

/** 物語の場面（beat）を置く場所 */
export const BeatAtSchema = z.union([
  z.literal('start'),
  z.enum(['planet', 'station', 'wreck', 'signal']),
  z.strictObject({ with: z.string() }),
  /** 先に書いた場面の場所に最も近い、別の場所（place で種類を絞れる。信号には置かない） */
  z.strictObject({ near: z.string(), place: z.enum(['planet', 'station', 'wreck']).optional() }),
  z.strictObject({
    kind: PoiKindSchema,
    /** 始まりの場所には置かない */
    awayFromStart: z.boolean().optional(),
    /** この地図があればそこに置く（星域にも優先して入れる） */
    prefer: z.array(z.string()).min(1).optional(),
  }),
])
export type BeatAt = z.infer<typeof BeatAtSchema>

export const BeatSchema = z.strictObject({
  id: z.string().min(1),
  /** この章のあいだだけ現れる（配列ならそのどれか） */
  chapter: z.union([z.string(), z.array(z.string()).min(1)]),
  at: BeatAtSchema,
  scene: z.string(),
  /** 地上の地図での目印（1文字） */
  glyph: z.string().min(1).max(1),
  when: ConditionSchema.optional(),
  /** true なら入っただけでは済まない（done 効果で済ませる） */
  keep: z.boolean().optional(),
})
export type Beat = z.infer<typeof BeatSchema>

export const EventSchema = z.strictObject({
  id: z.string().min(1),
  at: EventSiteSchema,
  scene: z.string(),
  when: ConditionSchema.optional(),
  weight: z.number().positive().optional(),
  /** 大きいほど優先して引く（同じなら重みで抽選） */
  priority: z.number().int().optional(),
  repeat: z.boolean().optional(),
})
export type GameEvent = z.infer<typeof EventSchema>

export const EndingSchema = z.strictObject({
  id: z.string().min(1),
  title: z.string().min(1),
  text: z.array(SegmentSchema).min(1),
})
export type Ending = z.infer<typeof EndingSchema>

export const CAST_LOOKS = ['human', 'machine', 'alien', 'creature', 'thing'] as const

export const CastSchema = z.strictObject({
  id: z.string().min(1),
  name: z.string().min(1),
  role: z.string().min(1),
  /** 回想で出す小さな姿（既定は人） */
  look: z.strictObject({ kind: z.enum(CAST_LOOKS), color: HEX_COLOR.optional() }).optional(),
  /** 結末で出る後日談。条件に合う最初の1行 */
  epilogue: z.array(SegmentSchema).min(1),
})
export type Cast = z.infer<typeof CastSchema>

export const ItemSchema = z.strictObject({
  id: z.string().min(1),
  name: z.string().min(1),
  kind: z.enum(['consumable', 'equipment', 'key']),
  desc: z.string(),
  price: z.number().int().positive().optional(),
  use: z.array(EffectSchema).optional(),
  perks: z
    .strictObject({
      hazardImmune: z.boolean().optional(),
      /** 酸素を何歩ごとに1減らすか（既定は1歩ごと） */
      oxygenEvery: z.number().int().positive().optional(),
      /** 宇宙の危険地帯での被害を減らす割合（0〜1） */
      shield: z.number().min(0).max(1).optional(),
    })
    .optional(),
})
export type Item = z.infer<typeof ItemSchema>

const StartStatsSchema = z.strictObject({
  hp: z.number().int().positive(),
  oxygen: z.number().int().positive(),
  maxOxygen: z.number().int().positive(),
  fuel: z.number().int().nonnegative(),
  maxFuel: z.number().int().positive(),
  money: z.number().int().nonnegative(),
})

/** 場所を条件つきで閉ざす（封鎖・手配など） */
export const ClosureSchema = z.strictObject({
  at: z.union([z.literal('start'), z.strictObject({ beat: z.string() }), z.strictObject({ area: z.string() })]),
  when: ConditionSchema.optional(),
  block: z.array(z.enum(['land', 'shop'])).min(1),
  /** 降りようとした時・店に入ろうとした時に出る文 */
  text: z.string().min(1),
})
export type Closure = z.infer<typeof ClosureSchema>

export const StorySchema = z.strictObject({
  id: z.string().min(1),
  name: z.string().min(1),
  tagline: z.string().min(1),
  start: z.strictObject({
    stats: StartStatsSchema,
    /** 物語が始まる場所の地図 */
    area: z.string(),
    scene: z.string(),
    items: z.record(z.string(), z.number().int().positive()).optional(),
  }),
  /** この物語だけで抽選する項目（正体など） */
  picks: z.record(z.string(), z.array(PickOptionSchema).min(1)),
  shipScene: z.string(),
  /** 章の目的。条件つきの候補を並べると、章の途中で書き換わる */
  chapters: z.array(z.strictObject({ id: z.string().min(1), goal: z.union([z.string().min(1), z.array(VariantSchema).min(1)]) })).min(1),
  /** 物語だけの差し込み語。{kin} のように書く */
  words: z.record(z.string().regex(/^[a-z]+$/), z.array(VariantSchema).min(1)).optional(),
  /** 燃料が尽きて漂流した時の場面（無ければ共通の場面） */
  adriftScene: z.string().optional(),
  closures: z.array(ClosureSchema).optional(),
  beats: z.array(BeatSchema).min(1),
  events: z.array(EventSchema),
  cast: z.array(CastSchema),
  endings: z.array(EndingSchema).min(1),
  /** この物語だけで使う道具（大事な物など） */
  items: z.array(ItemSchema).optional(),
})
export type Story = z.infer<typeof StorySchema>

export const FlightSchema = z.strictObject({
  accel: z.number().positive(),
  maxSpeed: z.number().positive(),
  turnRate: z.number().positive(),
  drag: z.number().nonnegative(),
  fuelPerSec: z.number().positive(),
  approach: z.number().positive(),
  sensor: z.number().positive(),
  asteroidDamagePerSec: z.number().positive(),
  stormFuelPerSec: z.number().positive(),
})
export type Flight = z.infer<typeof FlightSchema>

export const WorldSchema = z.strictObject({
  sector: z.strictObject({
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    counts: z.strictObject({
      planet: z.number().int().nonnegative(),
      station: z.number().int().nonnegative(),
      wreck: z.number().int().nonnegative(),
      signal: z.number().int().nonnegative(),
    }),
    asteroids: z.number().int().nonnegative(),
    storms: z.number().int().nonnegative(),
  }),
  flight: FlightSchema,
  areaPools: z.strictObject({
    planet: z.array(z.string()),
    station: z.array(z.string()),
    wreck: z.array(z.string()),
  }),
  histories: z
    .array(NamedSchema.extend({ desc: z.string(), fuelPrice: z.number().int().positive(), vars: z.record(z.string(), z.string()) }))
    .min(1),
  aliens: z.array(NamedSchema.extend({ ecology: z.string(), taboo: z.string() })).min(1),
  personas: z.array(NamedSchema).min(1),
  companionNames: z.array(z.string()).min(1),
  shipNames: z.array(z.string()).min(1),
  playerNames: z.array(z.string()).min(1),
  oxygenOutDamage: z.number().int().positive(),
  products: z.strictObject({
    fuel: z.strictObject({ name: z.string(), amount: z.number().int().positive(), desc: z.string() }),
    oxygen: z.strictObject({ name: z.string(), amount: z.number().int().positive(), price: z.number().int().positive(), desc: z.string() }),
  }),
  adriftScene: z.string(),
  deathEndings: z.strictObject({ oxygen: z.string(), wounds: z.string() }),
  events: z.array(EventSchema),
  endings: z.array(EndingSchema),
})
export type World = z.infer<typeof WorldSchema>

export interface GameData {
  readonly world: World
  readonly items: Readonly<Record<string, Item>>
  readonly stories: Readonly<Record<string, Story>>
  readonly scenes: Readonly<Record<string, Scene>>
  readonly areas: Readonly<Record<string, Area>>
  /** 全物語と共通の結末をまとめたもの */
  readonly endings: Readonly<Record<string, Ending>>
  /** 物語ごとの、共通の出来事も含めた出来事 */
  readonly events: Readonly<Record<string, readonly GameEvent[]>>
}
