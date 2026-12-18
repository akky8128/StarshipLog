import type { GameData, PickOption } from '../data/schema'

/** そのシナリオで抽選される項目と、その候補 */
export function pickOptions(data: GameData, scenarioId: string): Readonly<Record<string, readonly PickOption[]>> {
  return data.scenarios[scenarioId]?.picks ?? {}
}

/** 抽選された項目の表示名 */
export function pickName(data: GameData, scenarioId: string, key: string, value: string): string {
  return pickOptions(data, scenarioId)[key]?.find((o) => o.id === value)?.name ?? value
}
