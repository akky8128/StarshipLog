import type { PoiKind, SlotId } from '../data/schema'

/** 宇宙に浮かぶ場所。周ごとに配置が変わる。 */
export interface Poi {
  readonly id: string
  readonly kind: PoiKind
  readonly x: number
  readonly y: number
  /** 近づいたとみなす半径（描画の大きさにも使う） */
  readonly r: number
  readonly name: string
  /** 降りて歩ける地図。信号には無い。 */
  readonly area: string | null
}

export type HazardKind = 'asteroid' | 'storm'

/** 宇宙の危険地帯（円形） */
export interface Hazard {
  readonly kind: HazardKind
  readonly x: number
  readonly y: number
  readonly r: number
}

export interface Sector {
  readonly width: number
  readonly height: number
  readonly pois: readonly Poi[]
  readonly hazards: readonly Hazard[]
}

export interface BeatPlacement {
  readonly poi: string
  /** 地上の地図のどの場所か。信号に置いた場合は null。 */
  readonly slot: SlotId | null
}

/** 1周ごとに抽選される組み合わせ。周の途中では変わらない。 */
export interface RunSetup {
  readonly story: string
  /** 歴史・異星の存在・仲間の人柄と、物語ごとの抽選（正体など） */
  readonly picks: Readonly<Record<string, string>>
  readonly companionName: string
  readonly shipName: string
  readonly sector: Sector
  readonly startPoi: string
  readonly beats: Readonly<Record<string, BeatPlacement>>
  /** この周の燃料1回分の値段（歴史で決まる） */
  readonly fuelPrice: number
}

export interface Stats {
  readonly hp: number
  readonly maxHp: number
  readonly oxygen: number
  readonly maxOxygen: number
  readonly fuel: number
  readonly maxFuel: number
  readonly money: number
}

/** 宇宙での船の位置と速度 */
export interface Ship {
  readonly x: number
  readonly y: number
  readonly vx: number
  readonly vy: number
  /** 向き（ラジアン。0 が右、時計回り） */
  readonly angle: number
}

/** 場面や店を閉じると、降りていれば地上（explore）、宇宙なら操縦（space）に戻る */
export type Mode =
  | { readonly kind: 'explore' }
  | { readonly kind: 'space' }
  | { readonly kind: 'scene'; readonly scene: string }
  | { readonly kind: 'shop' }
  | { readonly kind: 'ending'; readonly ending: string }

/** 記録した場所の種類。宇宙（船の中）なら space。 */
export type LogPlace = PoiKind | 'space'

/** 結末で振り返る「鍵となった選択」 */
export interface LogEntry {
  /** 物語が書いた、選択の要約 */
  readonly text: string
  /** プレイヤーが選んだ選択肢の言葉 */
  readonly choice: string | null
  /** その場面の最後の一文 */
  readonly quote: string | null
  readonly place: LogPlace | null
  readonly area: string | null
  /** 共通の出来事（どの物語でも起きる寄り道）での選択 */
  readonly side: boolean
}

export interface RunState {
  readonly version: 3
  readonly seed: number
  /** 出来事の抽選を毎回変えるための通し番号 */
  readonly nonce: number
  readonly playerName: string
  readonly setup: RunSetup
  readonly chapter: string
  /** 今降りている場所。宇宙にいるときは null。 */
  readonly poi: string | null
  readonly area: string
  readonly x: number
  readonly y: number
  readonly ship: Ship
  readonly stats: Stats
  readonly items: Readonly<Record<string, number>>
  readonly flags: Readonly<Record<string, boolean>>
  readonly counters: Readonly<Record<string, number>>
  /** 判明した抽選項目（正体など）の名前 */
  readonly learned: readonly string[]
  readonly discovered: readonly string[]
  readonly met: readonly string[]
  /** 一行から去った人物 */
  readonly left: readonly string[]
  /** 選択肢を選んで抜けた場面 */
  readonly seen: readonly string[]
  /** 鍵となった選択 */
  readonly log: readonly LogEntry[]
  readonly mode: Mode
  readonly steps: number
  /** 宇宙で使った燃料・受けた傷の端数（1に満たない分を持ち越す） */
  readonly fuelAcc: number
  readonly hurtAcc: number
  readonly message: string | null
}

export type Dir = 'up' | 'down' | 'left' | 'right'

/** 宇宙での操縦。thrust: 1 で前進、-1 で逆噴射。turn: -1 で左、1 で右。 */
export interface FlyInput {
  readonly thrust: -1 | 0 | 1
  readonly turn: -1 | 0 | 1
}

export type Action =
  | { readonly type: 'move'; readonly dir: Dir }
  | { readonly type: 'choose'; readonly index: number }
  | { readonly type: 'fly'; readonly input: FlyInput; readonly dt: number }
  | { readonly type: 'approach' }
  | { readonly type: 'shipMenu' }
  | { readonly type: 'buy'; readonly product: string }
  | { readonly type: 'use'; readonly item: string }
  | { readonly type: 'close' }
