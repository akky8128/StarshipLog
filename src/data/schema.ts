import { z } from 'zod'

// ゲームデータの形式（第3版）。AIで大量に生成したデータも、この形式に合わないものは読み込まない。
// ここには場面・条件・効果など共通の部品を置く。世界と星系は schemaWorld.ts、シナリオとイベントは schemaStory.ts。

export const STAT_KEYS = ['hp', 'money', 'oxygen', 'fuel'] as const
export const StatKeySchema = z.enum(STAT_KEYS)
export type StatKey = z.infer<typeof StatKeySchema>

/** 寄れる場所の種類。どれも降りて歩ける地図を持つ。 */
export const PLACE_KINDS = ['planet', 'station', 'wreck'] as const
export const PlaceKindSchema = z.enum(PLACE_KINDS)
export type PlaceKind = z.infer<typeof PlaceKindSchema>

export const CLOCKS = ['ship', 'home'] as const

export type Condition =
  | { flag: string; is?: boolean }
  | { counter: string; gte?: number; lte?: number }
  | { item: string; has?: boolean }
  | { stat: StatKey; gte?: number; lte?: number }
  | { pick: string; is: string }
  | { chapter: string }
  /** 今いる場所の種類 */
  | { place: PlaceKind }
  /** 今いる場所（場所のID） */
  | { at: string }
  /** 今いる星系 */
  | { system: string }
  /** 今いるのが、シナリオの固定の寄港地（stop の ID）か */
  | { stop: string }
  /** 地上に降りているか（false なら船で宇宙にいる） */
  | { landed: boolean }
  | { met: string }
  /** その場面を（選択肢を選んで）抜けたことがあるか */
  | { seen: string; is?: boolean }
  /** 人物が一行から去っているか */
  | { left: string }
  /** お金が燃料1回分の値段に届くか */
  | { afford: 'fuel'; is?: boolean }
  /** 主人公の職業 */
  | { job: string }
  /** 船の時間・故郷の時間で、旅を始めてから何年過ぎたか */
  | { clock: (typeof CLOCKS)[number]; gteYears?: number; lteYears?: number }
  /** 道中のイベントを結んだか（is で結びの ID を指定できる） */
  | { resolved: string; is?: string }
  | { all: Condition[] }
  | { any: Condition[] }
  | { not: Condition }

const id = z.string().min(1)

export const ConditionSchema: z.ZodType<Condition> = z.lazy(() =>
  z.union([
    z.strictObject({ flag: id, is: z.boolean().optional() }),
    z.strictObject({ counter: id, gte: z.number().optional(), lte: z.number().optional() }),
    z.strictObject({ item: id, has: z.boolean().optional() }),
    z.strictObject({ stat: StatKeySchema, gte: z.number().optional(), lte: z.number().optional() }),
    z.strictObject({ pick: id, is: id }),
    z.strictObject({ chapter: id }),
    z.strictObject({ place: PlaceKindSchema }),
    z.strictObject({ at: id }),
    z.strictObject({ system: id }),
    z.strictObject({ stop: id }),
    z.strictObject({ landed: z.boolean() }),
    z.strictObject({ met: id }),
    z.strictObject({ seen: id, is: z.boolean().optional() }),
    z.strictObject({ left: id }),
    z.strictObject({ afford: z.literal('fuel'), is: z.boolean().optional() }),
    z.strictObject({ job: id }),
    z.strictObject({ clock: z.enum(CLOCKS), gteYears: z.number().nonnegative().optional(), lteYears: z.number().nonnegative().optional() }),
    z.strictObject({ resolved: id, is: id.optional() }),
    z.strictObject({ all: z.array(ConditionSchema) }),
    z.strictObject({ any: z.array(ConditionSchema) }),
    z.strictObject({ not: ConditionSchema }),
  ]),
)

export type Effect =
  | { flag: string; value?: boolean }
  /** 数を足す。min / max で上下限をつけられる */
  | { counter: string; add: number; min?: number; max?: number }
  | { stat: StatKey; add: number }
  | { give: string; n?: number }
  | { take: string; n?: number }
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
  /** 航海日誌の項目を開く */
  | { note: string }
  /** 道中のイベントを、この結びで終える */
  | { resolve: string }
  /** 時が過ぎる（日数。船の時間も故郷の時間も同じだけ進む） */
  | { wait: number }
  /** 地上から船に乗り、宇宙（航路図）へ出る */
  | { launch: true }
  /** 店を開く */
  | { shop: true }
  /** 別の場面へ移る（条件つきの効果と組み合わせて使う） */
  | { goto: string }
  /** 条件で効果を分ける */
  | { if: Condition; then: Effect[]; else?: Effect[] }
  /** 運で効果を分ける（chance は成功する確率 0〜1） */
  | { chance: number; then: Effect[]; else?: Effect[] }

/** 絵に使う色。#rgb か #rrggbb */
export const HEX_COLOR = z.string().regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, '色は #rgb か #rrggbb で書いてください')

export const EffectSchema: z.ZodType<Effect> = z.lazy(() =>
  z.union([
    z.strictObject({ flag: id, value: z.boolean().optional() }),
    z.strictObject({ counter: id, add: z.number().int(), min: z.number().int().optional(), max: z.number().int().optional() }),
    z.strictObject({ stat: StatKeySchema, add: z.number().int() }),
    z.strictObject({ give: id, n: z.number().int().positive().optional() }),
    z.strictObject({ take: id, n: z.number().int().positive().optional() }),
    z.strictObject({ ending: id }),
    z.strictObject({ chapter: id }),
    z.strictObject({ done: id }),
    z.strictObject({ log: id, quote: z.string().min(1).optional() }),
    z.strictObject({ meet: id }),
    z.strictObject({ leave: id }),
    z.strictObject({ rejoin: id }),
    z.strictObject({ note: id }),
    z.strictObject({ resolve: id }),
    z.strictObject({ wait: z.number().int().positive() }),
    z.strictObject({ launch: z.literal(true) }),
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

export const PointSchema = z.strictObject({ x: z.number().int().nonnegative(), y: z.number().int().nonnegative() })
export type Point = z.infer<typeof PointSchema>

export const PickOptionSchema = z.strictObject({ id: id, name: id, desc: z.string().optional() })
export type PickOption = z.infer<typeof PickOptionSchema>

export const EndingSchema = z.strictObject({
  id: z.string().min(1),
  title: z.string().min(1),
  text: z.array(SegmentSchema).min(1),
})
export type Ending = z.infer<typeof EndingSchema>

export const CAST_LOOKS = ['human', 'machine', 'alien', 'creature', 'thing'] as const
/** 人の服装。主人公はこのうち PLAYER_OUTFITS から選ぶ */
export const OUTFITS = ['suit', 'overalls', 'jacket', 'coat', 'plain'] as const
export type Outfit = (typeof OUTFITS)[number]
export const PLAYER_OUTFITS = ['suit', 'overalls', 'jacket', 'coat'] as const satisfies readonly Outfit[]
export const HAIR_STYLES = ['short', 'long', 'tied', 'bald'] as const
export type HairStyle = (typeof HAIR_STYLES)[number]
export const AGES = ['adult', 'kid', 'elder'] as const

/** 地図に置く物の絵（物語の場面・イベントの場所・調べられる物）。登場人物が待つ場所は、cast の ID を書く */
export const SITE_ICONS = [
  'monument', 'garden', 'greenhouse', 'field', 'rocks', 'window', 'tower', 'books', 'house', 'gift', 'stage', 'gate',
  'mailbox', 'telescope', 'lighthouse', 'cargo', 'signal', 'terminal', 'locker', 'board', 'capsule', 'rover', 'plate', 'sign', 'pad',
] as const
export type SiteIcon = (typeof SITE_ICONS)[number]

/** 人物の見た目。書かなかった所は ID から決まる（同じ人はいつも同じ姿） */
export const LookSchema = z.strictObject({
  kind: z.enum(CAST_LOOKS),
  /** 服の色（人以外は体の色） */
  color: HEX_COLOR.optional(),
  outfit: z.enum(OUTFITS).optional(),
  hair: z.enum(HAIR_STYLES).optional(),
  hairColor: HEX_COLOR.optional(),
  skin: HEX_COLOR.optional(),
  age: z.enum(AGES).optional(),
})
export type Look = z.infer<typeof LookSchema>

/** 名前の付く人物。1つのシナリオ・イベントで3人まで。 */
export const CastSchema = z.strictObject({
  id: z.string().min(1),
  name: z.string().min(1),
  role: z.string().min(1),
  /** 船に同乗している（船内の絵に座る） */
  aboard: z.boolean().optional(),
  /** 姿（既定は ID から決まる人） */
  look: LookSchema.optional(),
  /** 結末で出る後日談。条件に合う最初の1行 */
  epilogue: z.array(SegmentSchema).min(1),
})
export type Cast = z.infer<typeof CastSchema>

/** 航海日誌の項目。世界や星系の説明は本文に書かず、ここに書く。 */
export const NoteSchema = z.strictObject({
  id: z.string().min(1),
  title: z.string().min(1).max(20),
  text: z.array(z.string().min(1)).min(1).max(4),
})
export type Note = z.infer<typeof NoteSchema>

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
      /** 航路の危険を突っ切る時の被害を減らす割合（0〜1） */
      shield: z.number().min(0).max(1).optional(),
    })
    .optional(),
})
export type Item = z.infer<typeof ItemSchema>

export type { GameData } from './gameData'
