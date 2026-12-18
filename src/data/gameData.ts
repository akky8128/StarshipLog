import type { Ending, Item, Note, Scene } from './schema'
import type { GameEvent, Outcome, Scenario } from './schemaStory'
import type { Place, StarSystem, World } from './schemaWorld'

/** 寄れる場所と、それがある星系 */
export interface PlaceInfo extends Place {
  readonly system: string
}

/** イベントの結びと、それを持つイベント */
export interface OutcomeInfo extends Outcome {
  readonly event: string
}

/** 読み込んで検証したゲームデータ */
export interface GameData {
  readonly world: World
  readonly items: Readonly<Record<string, Item>>
  readonly systems: Readonly<Record<string, StarSystem>>
  readonly places: Readonly<Record<string, PlaceInfo>>
  readonly scenarios: Readonly<Record<string, Scenario>>
  readonly events: Readonly<Record<string, GameEvent>>
  readonly scenes: Readonly<Record<string, Scene>>
  /** 共通とシナリオの結末 */
  readonly endings: Readonly<Record<string, Ending>>
  readonly outcomes: Readonly<Record<string, OutcomeInfo>>
  /** 航海日誌の項目（世界・星系・シナリオ・イベント） */
  readonly notes: Readonly<Record<string, Note>>
}
