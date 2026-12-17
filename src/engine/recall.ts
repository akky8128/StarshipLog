import { CAST_LOOKS, type GameData } from '../data/schema'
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

/** 結末の前に1枚ずつ見せる回想。選んだことを順に、次に出会った人々を。 */
export function recallCards(run: RunState, data: GameData): RecallCard[] {
  const ctx = buildContext(run, data)
  const choices: RecallCard[] = run.log.map((entry) => ({ kind: 'choice', entry }))
  const cast = data.stories[run.setup.story]?.cast ?? []
  const people: RecallCard[] = cast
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

/** 船内の絵に座る仲間（{companion} の人物）。まだ出会っていないか、去っていれば null。 */
export function shipmate(run: RunState, data: GameData): { id: string; look: LookKind; color: string | null } | null {
  const mate = data.stories[run.setup.story]?.cast.find((c) => c.name === '{companion}')
  if (!mate || !run.met.includes(mate.id) || run.left.includes(mate.id)) return null
  return { id: mate.id, look: mate.look?.kind ?? 'human', color: mate.look?.color ?? null }
}
