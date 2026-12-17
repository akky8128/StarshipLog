import type { GameData } from '../data/schema'
import type { RunState } from './state'

export interface ActivePerks {
  readonly hazardImmune: boolean
  readonly oxygenEvery: number
  readonly shield: number
}

/** 持っている装備と大事な物の効果を合わせる */
export function perksOf(state: RunState, data: GameData): ActivePerks {
  return Object.keys(state.items)
    .map((id) => data.items[id])
    .filter((item) => item !== undefined && item.kind !== 'consumable')
    .reduce<ActivePerks>(
      (acc, item) => ({
        hazardImmune: acc.hazardImmune || (item?.perks?.hazardImmune ?? false),
        oxygenEvery: Math.max(acc.oxygenEvery, item?.perks?.oxygenEvery ?? 1),
        shield: Math.max(acc.shield, item?.perks?.shield ?? 0),
      }),
      { hazardImmune: false, oxygenEvery: 1, shield: 0 },
    )
}
