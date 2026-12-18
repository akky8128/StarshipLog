import { z } from 'zod'
import { ConditionSchema, EndingSchema, HEX_COLOR, LookSchema, NoteSchema, PlaceKindSchema, SegmentSchema, SITE_ICONS } from './schema'

// 世界（職業・移動・航路の危険・回り道・店）と、星系・寄れる場所の形式

const id = z.string().min(1)
const count = z.number().int().nonnegative()

export const JobSchema = z.strictObject({
  id,
  name: z.string().min(1).max(8),
  /** 一行の説明（職業が決まった時に出す） */
  desc: z.string().min(1),
  /** 始まりの特典（シナリオの数値に足す） */
  bonus: z
    .strictObject({
      money: count.optional(),
      fuel: count.optional(),
      items: z.record(z.string(), z.number().int().positive()).optional(),
    })
    .optional(),
})
export type Job = z.infer<typeof JobSchema>

/** 移動の費用。星系の中は軌道の差（AU）、星系の間は距離（光年）で決まる。 */
export const TravelSchema = z.strictObject({
  localFuelBase: count,
  localFuelPerAu: z.number().nonnegative(),
  localDaysBase: count,
  localDaysPerAu: z.number().nonnegative(),
  jumpFuelBase: count,
  jumpFuelPerLy: z.number().nonnegative(),
  /** 星系の間を渡る速さ（光の速さに対する割合。0〜1） */
  speed: z.number().positive().lt(1),
  /** 加速・減速にかかる、故郷の時間での年数 */
  accelYears: z.number().nonnegative(),
})
export type Travel = z.infer<typeof TravelSchema>

/** 航路の危険。迂回すると燃料と時間が余計にかかり、突っ切ると船体（HP）が傷む。 */
export const RouteHazardSchema = z.strictObject({
  id,
  name: z.string().min(1).max(10),
  weight: z.number().positive().optional(),
  detour: z.strictObject({ fuel: count, days: count }),
  through: z.strictObject({ hp: count }),
})
export type RouteHazard = z.infer<typeof RouteHazardSchema>

/** 自由な段に並べる候補の数の上限（航路図に番号を描けるのは4つまで） */
export const MAX_BRANCHES = 4

export const WorldSchema = z.strictObject({
  jobs: z.array(JobSchema).min(1),
  travel: TravelSchema,
  hazards: z.array(RouteHazardSchema).min(1),
  /** 航路1本に危険がある確率 */
  hazardChance: z.number().min(0).max(1),
  /** 自由な寄港地の段に並べる候補の数 */
  branches: z
    .strictObject({ min: z.number().int().min(1), max: z.number().int().min(1).max(MAX_BRANCHES) })
    .refine((b) => b.max >= b.min, { message: 'branches の max は min 以上にしてください' }),
  /** 回り道（燃料切れ・大けが）の場面と、回数の上限を超えた時の結末 */
  mishaps: z.strictObject({ fuel: id, wounds: id, limit: z.number().int().positive(), ending: id }),
  oxygenOutDamage: z.number().int().positive(),
  products: z.strictObject({
    fuel: z.strictObject({ name: id, amount: z.number().int().positive(), price: z.number().int().positive(), desc: z.string() }),
    oxygen: z.strictObject({ name: id, amount: z.number().int().positive(), price: z.number().int().positive(), desc: z.string() }),
  }),
  shipNames: z.array(z.string().min(1)).min(1),
  playerNames: z.array(z.string().min(1)).min(1),
  /** 旅の始めに開く日誌の項目 */
  startNotes: z.array(id),
  notes: z.array(NoteSchema),
  endings: z.array(EndingSchema),
})
export type World = z.infer<typeof WorldSchema>

export const STAR_KINDS = ['yellow', 'red', 'pulsar', 'blackhole', 'none'] as const
export type StarKind = (typeof STAR_KINDS)[number]

/** 地上の地図の作り方。indoor は部屋と通路、outdoor は地表と着陸場の基地。 */
export const MapSpecSchema = z.strictObject({
  style: z.enum(['indoor', 'outdoor']),
  /** 色合い（ui/art/themes.ts の名前） */
  theme: id,
  /** 屋内に空気があるか（無ければ酸素が減る）。屋外の基地の中には常に空気がある */
  air: z.boolean(),
  /** 危険な地形（無ければ置かない） */
  hazard: z.strictObject({ name: z.string().min(1), damage: z.number().int().positive() }).optional(),
  /** 屋外に湖や海を置くか */
  water: z.boolean().optional(),
})
export type MapSpec = z.infer<typeof MapSpecSchema>

/** その場所にいる人や物（話しかける・調べると短い場面が出る） */
export const PlacePersonSchema = z.strictObject({
  id,
  kind: z.enum(['npc', 'thing']),
  /** 物（thing）の絵 */
  icon: z.enum(SITE_ICONS).optional(),
  /** 人（npc）の姿。書かなければ ID から決まる */
  look: LookSchema.optional(),
  scene: id,
  when: ConditionSchema.optional(),
})
export type PlacePerson = z.infer<typeof PlacePersonSchema>

export const PlaceSchema = z.strictObject({
  id,
  name: z.string().min(1).max(10),
  kind: PlaceKindSchema,
  /** 一行の説明（航路図で出す） */
  desc: z.string().min(1).max(30),
  /** 星系の中での軌道の大きさ（AU）。星系の中の移動の費用に使う */
  orbit: z.number().nonnegative(),
  look: z.strictObject({ color: HEX_COLOR, accent: HEX_COLOR }),
  map: MapSpecSchema,
  /** 店の品（fuel・oxygen・道具のID） */
  shop: z.array(id).optional(),
  /** 地図の中の目印になる場所の名前（物語やイベントの場所を置く） */
  spots: z.tuple([id, id, id]),
  people: z.array(PlacePersonSchema).optional(),
  /** 降り立った時の一言 */
  arrival: z.array(SegmentSchema).max(2).optional(),
  /** false なら、自由な寄港地の候補にしない（シナリオの固定の寄港地だけで使う） */
  stopover: z.boolean().optional(),
  /** 降り立つと故郷の時計が進む（ブラックホールの近くなど） */
  timeWarp: z.strictObject({ homeDays: z.number().int().positive(), text: z.string().min(1) }).optional(),
})
export type Place = z.infer<typeof PlaceSchema>

export const StarSystemSchema = z.strictObject({
  id,
  name: z.string().min(1).max(8),
  /** 一行の説明 */
  desc: z.string().min(1).max(30),
  star: z.enum(STAR_KINDS),
  /** 星図の上の位置（光年）。太陽系が (0, 0) */
  x: z.number(),
  y: z.number(),
  /** 初めて降り立つと開く日誌の項目 */
  note: NoteSchema,
  notes: z.array(NoteSchema).optional(),
  places: z.array(PlaceSchema).min(1),
})
export type StarSystem = z.infer<typeof StarSystemSchema>
