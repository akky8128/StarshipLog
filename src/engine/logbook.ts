import type { LogEntry, LogPlace, RunState } from './state'

/** 結末で振り返る、主軸の物語の選択の数の上限 */
export const MAX_LOG = 10
/** 道中のイベントでの選択の数の上限 */
export const MAX_SIDE_LOG = 8

/** 選択肢を選んだ瞬間のこと（回想で添える）。効果で場面や場所が変わる前に決めておく。 */
export interface Moment {
  readonly choice: string
  readonly quote: string | null
  readonly place: LogPlace
  readonly area: string | null
  readonly side: boolean
}

/** 今いる場所の種類。宇宙（船の中）なら space。 */
export function placeOf(state: RunState): LogPlace {
  if (!state.landed) return 'space'
  return state.setup.route.nodes.find((n) => n.id === state.node)?.kind ?? 'space'
}

function placeIdOf(state: RunState): string | null {
  if (!state.landed) return null
  return state.setup.route.nodes.find((n) => n.id === state.node)?.place ?? null
}

/** 主軸の物語の場面か（シナリオの場面のIDは「シナリオのID_」で始まる） */
export function isStoryScene(sceneId: string, scenarioId: string): boolean {
  return sceneId.startsWith(`${scenarioId}_`)
}

/** 今の場面と場所から、選んだ瞬間のことを作る */
export function momentOf(state: RunState, choice: string, quote: string | null): Moment {
  const scene = state.mode.kind === 'scene' ? state.mode.scene : null
  return {
    choice,
    quote,
    place: placeOf(state),
    area: placeIdOf(state),
    side: scene !== null && !isStoryScene(scene, state.setup.scenario),
  }
}

export function makeEntry(state: RunState, text: string, quote: string | null, moment: Moment | undefined): LogEntry {
  const at = moment ?? momentOf(state, '', null)
  return { text, choice: moment?.choice ?? null, quote: quote ?? at.quote, place: at.place, area: at.area, side: at.side }
}

/** 記録を足す。上限を超えたら、同じ種類（主軸／道中）のいちばん古いものを消す。 */
export function addLog(log: readonly LogEntry[], entry: LogEntry): readonly LogEntry[] {
  const next = [...log, entry]
  const limit = entry.side ? MAX_SIDE_LOG : MAX_LOG
  const same = next.filter((e) => e.side === entry.side)
  if (same.length <= limit) return next
  const oldest = same[0]
  return next.filter((e) => e !== oldest)
}
