import type { Outfit, PlaceKind } from '../data/schema'

/** 航路図の寄港地1つ。layer が航路図の段（左から0, 1, 2…）。 */
export interface RouteNode {
  readonly id: string
  readonly layer: number
  readonly system: string
  readonly place: string
  /** 場所の種類 */
  readonly kind: PlaceKind
  /** シナリオの固定の寄港地なら、その名前（start・goal など）。自由な寄港地は null */
  readonly stop: string | null
  /** 置かれた道中のイベント（無ければ null） */
  readonly event: string | null
}

/** 周ごとに作る航路図。段 i のどの寄港地からも、段 i+1 のどの寄港地へも行ける。 */
export interface Route {
  readonly nodes: readonly RouteNode[]
  /** 危険のある航路。キーは「出発のID>着くID」、値は危険のID */
  readonly hazards: Readonly<Record<string, string>>
}

/** 1周ごとに決まる組み合わせ。周の途中では変わらない。 */
export interface RunSetup {
  readonly job: string
  readonly scenario: string
  /** シナリオごとの抽選 */
  readonly picks: Readonly<Record<string, string>>
  readonly shipName: string
  readonly route: Route
  /** 燃料1回分の値段 */
  readonly fuelPrice: number
  /** 主人公の服装 */
  readonly outfit: Outfit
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

/** 二つの時計（旅を始めてからの日数） */
export interface Clock {
  readonly ship: number
  readonly home: number
}

/** 場面や店を閉じると、地上にいれば探索（explore）、宇宙なら航路図（route）に戻る */
export type Mode =
  | { readonly kind: 'explore' }
  | { readonly kind: 'route' }
  | { readonly kind: 'scene'; readonly scene: string }
  | { readonly kind: 'shop' }
  | { readonly kind: 'ending'; readonly ending: string }

/** 記録した場所の種類。宇宙（船の中）なら space。 */
export type LogPlace = PlaceKind | 'space'

/** 結末で振り返る「鍵となった選択」 */
export interface LogEntry {
  /** 物語が書いた、選択の要約 */
  readonly text: string
  /** プレイヤーが選んだ選択肢の言葉 */
  readonly choice: string | null
  /** その場面の最後の一文 */
  readonly quote: string | null
  readonly place: LogPlace | null
  /** その時いた場所のID（宇宙なら null） */
  readonly area: string | null
  /** 道中のイベントでの選択 */
  readonly side: boolean
}

export interface RunState {
  readonly version: 4
  readonly seed: number
  /** 運の抽選を毎回変えるための通し番号 */
  readonly nonce: number
  readonly playerName: string
  readonly setup: RunSetup
  readonly chapter: string
  /** 今いる寄港地（航路図の node の ID） */
  readonly node: string
  /** 地上に降りているか（false なら船で宇宙にいる） */
  readonly landed: boolean
  /** 寄港地へ向かう途中（旅の途中の場面が済んだら降り立つ） */
  readonly arriving: boolean
  readonly x: number
  readonly y: number
  readonly stats: Stats
  readonly items: Readonly<Record<string, number>>
  readonly flags: Readonly<Record<string, boolean>>
  readonly counters: Readonly<Record<string, number>>
  readonly clock: Clock
  /** 開いた日誌の項目 */
  readonly notes: readonly string[]
  /** 結んだイベントと、その結び */
  readonly resolved: Readonly<Record<string, string>>
  /** 通った寄港地（順に） */
  readonly visited: readonly string[]
  readonly met: readonly string[]
  /** 一行から去った人物 */
  readonly left: readonly string[]
  /** 選択肢を選んで抜けた場面 */
  readonly seen: readonly string[]
  /** 鍵となった選択 */
  readonly log: readonly LogEntry[]
  readonly mode: Mode
  readonly steps: number
  readonly message: string | null
}

export type Dir = 'up' | 'down' | 'left' | 'right'

export type Action =
  | { readonly type: 'move'; readonly dir: Dir }
  | { readonly type: 'choose'; readonly index: number }
  /** 次の寄港地へ飛ぶ。危険のある航路では through: true で突っ切る（既定は迂回） */
  | { readonly type: 'travel'; readonly to: string; readonly through?: boolean }
  /** 宇宙から、今いる寄港地に降りる */
  | { readonly type: 'land' }
  | { readonly type: 'shipMenu' }
  | { readonly type: 'buy'; readonly product: string }
  | { readonly type: 'use'; readonly item: string }
  | { readonly type: 'close' }
