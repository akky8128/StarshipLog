import type { RunState } from './state'

export const MAX_RECENT = 10

export interface RecentRun {
  readonly name: string
  readonly scenario: string
  readonly job: string
  readonly ending: string
  readonly date: string
}

/** 周をまたいで残る記録。強さは引き継がない。 */
export interface Records {
  readonly version: 3
  readonly runs: number
  /** 見た結末と、その回数 */
  readonly endings: Readonly<Record<string, number>>
  readonly scenarios: readonly string[]
  /** 見たイベントの結び */
  readonly outcomes: readonly string[]
  /** 訪れた星系 */
  readonly systems: readonly string[]
  readonly recent: readonly RecentRun[]
}

export const EMPTY_RECORDS: Records = {
  version: 3,
  runs: 0,
  endings: {},
  scenarios: [],
  outcomes: [],
  systems: [],
  recent: [],
}

function union(list: readonly string[], add: readonly string[]): readonly string[] {
  const fresh = add.filter((a, i) => !list.includes(a) && add.indexOf(a) === i)
  return fresh.length === 0 ? list : [...list, ...fresh]
}

function visitedSystems(run: RunState): string[] {
  return run.visited.flatMap((id) => {
    const node = run.setup.route.nodes.find((n) => n.id === id)
    return node ? [node.system] : []
  })
}

export function startRunRecord(records: Records, run: RunState): Records {
  return { ...records, runs: records.runs + 1, scenarios: union(records.scenarios, [run.setup.scenario]) }
}

/** 周の途中で分かったこと（イベントの結び・訪れた星系）を記録に足す。何も増えなければ同じ記録を返す。 */
export function syncRecords(records: Records, run: RunState): Records {
  const outcomes = union(records.outcomes, Object.values(run.resolved))
  const systems = union(records.systems, visitedSystems(run))
  return outcomes === records.outcomes && systems === records.systems ? records : { ...records, outcomes, systems }
}

export function finishRunRecord(records: Records, run: RunState, ending: string, date: string): Records {
  const synced = syncRecords(records, run)
  const entry: RecentRun = { name: run.playerName, scenario: run.setup.scenario, job: run.setup.job, ending, date }
  return {
    ...synced,
    endings: { ...synced.endings, [ending]: (synced.endings[ending] ?? 0) + 1 },
    recent: [entry, ...synced.recent].slice(0, MAX_RECENT),
  }
}

/** 直前の周のシナリオ（次の周で同じシナリオを後ろに回すため） */
export function lastScenario(records: Records): string | null {
  return records.recent[0]?.scenario ?? null
}
