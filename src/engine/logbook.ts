import type { LogEntry, LogPlace, RunState } from './state'

/** 結末で振り返る、物語の選択の数の上限 */
export const MAX_LOG = 12
/** 共通の出来事（寄り道）での選択は、これだけしか残さない */
export const MAX_SIDE_LOG = 2

/** 選択肢を選んだ瞬間のこと（回想で添える）。効果で場面や場所が変わる前に決めておく。 */
export interface Moment {
  readonly choice: string
  readonly quote: string | null
  readonly place: LogPlace
  readonly area: string | null
  readonly side: boolean
}

/** 今いる場所の種類。宇宙なら space。 */
export function placeOf(state: RunState): LogPlace {
  if (state.poi === null) return 'space'
  return state.setup.sector.pois.find((p) => p.id === state.poi)?.kind ?? 'space'
}

/** 物語の場面か（物語の場面のIDは「物語のID_」で始まる） */
export function isStoryScene(sceneId: string, storyId: string): boolean {
  return sceneId.startsWith(`${storyId}_`)
}

/** 今の場面と場所から、選んだ瞬間のことを作る */
export function momentOf(state: RunState, choice: string, quote: string | null): Moment {
  const scene = state.mode.kind === 'scene' ? state.mode.scene : null
  return {
    choice,
    quote,
    place: placeOf(state),
    area: state.poi === null ? null : state.area,
    side: scene !== null && !isStoryScene(scene, state.setup.story),
  }
}

export function makeEntry(state: RunState, text: string, quote: string | null, moment: Moment | undefined): LogEntry {
  const at = moment ?? momentOf(state, '', null)
  return { text, choice: moment?.choice ?? null, quote: quote ?? at.quote, place: at.place, area: at.area, side: at.side }
}

/** 保存から読んだ記録を、種類ごとの上限までに丸める（古いものから消す） */
export function trimLog(log: readonly LogEntry[]): readonly LogEntry[] {
  return log.reduce<readonly LogEntry[]>((kept, entry) => addLog(kept, entry), [])
}

/** 記録を足す。上限を超えたら、同じ種類（物語／寄り道）のいちばん古いものを消す。 */
export function addLog(log: readonly LogEntry[], entry: LogEntry): readonly LogEntry[] {
  const next = [...log, entry]
  const limit = entry.side ? MAX_SIDE_LOG : MAX_LOG
  const same = next.filter((e) => e.side === entry.side)
  if (same.length <= limit) return next
  const oldest = same[0]
  return next.filter((e) => e !== oldest)
}
