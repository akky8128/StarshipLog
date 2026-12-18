import { CAST_LOOKS, type Cast, type GameData } from '../data/schema'
import { buildContext, fill, renderPages } from './text'
import type { LogEntry, RunState } from './state'

export type LookKind = (typeof CAST_LOOKS)[number]

/** 回想の1枚：鍵となった選択 */
export interface ChoiceCard {
  readonly kind: 'choice'
  readonly entry: LogEntry
}

/** 回想の1枚：出会った人の、その後 */
export interface PersonCard {
  readonly kind: 'person'
  readonly id: string
  readonly name: string
  readonly role: string
  readonly line: string | null
  readonly look: LookKind
  readonly color: string | null
  /** 旅の途中で一行から去った */
  readonly left: boolean
}

export type RecallCard = ChoiceCard | PersonCard

/** その周に出てきうる人物（シナリオと、航路図に置かれたイベントの人物） */
export function castOfRun(run: RunState, data: GameData): Cast[] {
  const scenario = data.scenarios[run.setup.scenario]?.cast ?? []
  const events = run.setup.route.nodes.flatMap((n) => (n.event ? (data.events[n.event]?.cast ?? []) : []))
  return [...scenario, ...events]
}

/** 結末の前に1枚ずつ見せる回想。選んだことを順に、次に出会った人々を。 */
export function recallCards(run: RunState, data: GameData): RecallCard[] {
  const ctx = buildContext(run, data)
  const choices: RecallCard[] = run.log.map((entry) => ({ kind: 'choice', entry }))
  const people: RecallCard[] = castOfRun(run, data)
    .filter((c) => run.met.includes(c.id))
    .map((c) => ({
      kind: 'person',
      id: c.id,
      name: fill(c.name, ctx),
      role: fill(c.role, ctx),
      line: renderPages(c.epilogue, run, data)[0]?.text ?? null,
      look: c.look?.kind ?? 'human',
      color: c.look?.color ?? null,
      left: run.left.includes(c.id),
    }))
  return [...choices, ...people]
}

/** 船内の絵に座る同乗者（aboard の人物）。まだ出会っていないか、去っていれば null。 */
export function shipmate(run: RunState, data: GameData): { id: string; look: LookKind; color: string | null } | null {
  const mate = (data.scenarios[run.setup.scenario]?.cast ?? []).find((c) => c.aboard && run.met.includes(c.id) && !run.left.includes(c.id))
  if (!mate) return null
  return { id: mate.id, look: mate.look?.kind ?? 'human', color: mate.look?.color ?? null }
}
