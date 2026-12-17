import type { RunState } from './state'

export const MAX_RECENT = 10

export interface RecentRun {
  readonly name: string
  readonly story: string
  readonly ending: string
  readonly date: string
}

/** 周をまたいで残る記録。強さは引き継がない。 */
export interface Records {
  readonly version: 2
  readonly runs: number
  readonly endings: Readonly<Record<string, number>>
  readonly stories: readonly string[]
  /** 判明した抽選項目。「identity:clone」のように持つ */
  readonly learned: readonly string[]
  readonly aliens: readonly string[]
  readonly histories: readonly string[]
  readonly recent: readonly RecentRun[]
}

export const EMPTY_RECORDS: Records = {
  version: 2,
  runs: 0,
  endings: {},
  stories: [],
  learned: [],
  aliens: [],
  histories: [],
  recent: [],
}

function union(list: readonly string[], add: readonly string[]): readonly string[] {
  const fresh = add.filter((a, i) => !list.includes(a) && add.indexOf(a) === i)
  return fresh.length === 0 ? list : [...list, ...fresh]
}

export function learnedKeys(run: RunState): string[] {
  return run.learned.flatMap((key) => {
    const value = run.setup.picks[key]
    return value === undefined ? [] : [`${key}:${value}`]
  })
}

export function startRunRecord(records: Records, run: RunState): Records {
  return {
    ...records,
    runs: records.runs + 1,
    stories: union(records.stories, [run.setup.story]),
    histories: union(records.histories, [run.setup.picks['history'] ?? '']),
  }
}

/** 周の途中で分かったこと（正体・出会った存在）を記録に足す。何も増えなければ同じ記録を返す。 */
export function syncRecords(records: Records, run: RunState): Records {
  const learned = union(records.learned, learnedKeys(run))
  const aliens = union(records.aliens, run.discovered)
  return learned === records.learned && aliens === records.aliens ? records : { ...records, learned, aliens }
}

export function finishRunRecord(records: Records, run: RunState, ending: string, date: string): Records {
  const synced = syncRecords(records, run)
  const entry: RecentRun = { name: run.playerName, story: run.setup.story, ending, date }
  return {
    ...synced,
    endings: { ...synced.endings, [ending]: (synced.endings[ending] ?? 0) + 1 },
    recent: [entry, ...synced.recent].slice(0, MAX_RECENT),
  }
}

/** 直前の周の物語（次の周で同じ物語を避けるため） */
export function lastStory(records: Records): string | null {
  return records.recent[0]?.story ?? null
}
