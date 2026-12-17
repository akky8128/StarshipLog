import type { GameData, PickOption } from '../data/schema'

/** その物語で抽選される項目と、その候補。共通の項目（歴史など）も含む。 */
export function pickOptions(data: GameData, storyId: string): Readonly<Record<string, readonly PickOption[]>> {
  const { world } = data
  const story = data.stories[storyId]
  return {
    history: world.histories,
    alien: world.aliens,
    persona: world.personas,
    ...(story?.picks ?? {}),
  }
}

/** 抽選された項目の表示名（正体の名前など） */
export function pickName(data: GameData, storyId: string, key: string, value: string): string {
  return pickOptions(data, storyId)[key]?.find((o) => o.id === value)?.name ?? value
}
