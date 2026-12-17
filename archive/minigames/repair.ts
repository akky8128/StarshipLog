import { createRng } from '../engine/rng'
import type { Difficulty, RepairState } from './types'

const SYSTEMS = 3
const START_LEVEL = 3
const MAX_LEVEL = 5
const ROUNDS = 5
const BASE_PARTS = 2
/** 1回に受けるダメージの合計 */
const DAMAGE: Record<Difficulty, readonly [number, number]> = { 1: [2, 2], 2: [2, 3], 3: [3, 4] }
const MAX_TRIES = 50

export interface RepairOptions {
  readonly difficulty: Difficulty
  readonly bonusParts: number
}

function makeSchedule(rng: ReturnType<typeof createRng>, difficulty: Difficulty): number[][] {
  const [min, max] = DAMAGE[difficulty]
  return Array.from({ length: ROUNDS }, () => {
    const total = rng.int(min, max)
    const round = Array.from({ length: SYSTEMS }, () => 0)
    for (let i = 0; i < total; i++) {
      const target = rng.int(0, SYSTEMS - 1)
      round[target] = (round[target] as number) + 1
    }
    return round
  })
}

/** 予告されたダメージを見て、危ないものから部品を回す配分 */
export function greedyAllocation(state: RepairState): number[] {
  const damage = state.schedule[state.round] ?? []
  const alloc = Array.from({ length: state.systems.length }, () => 0)
  for (let p = 0; p < state.parts; p++) {
    let best = -1
    let bestAfter = Infinity
    state.systems.forEach((level, i) => {
      const repaired = Math.min(state.maxLevel, level + (alloc[i] as number))
      if (repaired >= state.maxLevel) return
      const after = repaired - (damage[i] ?? 0)
      if (after < bestAfter) {
        bestAfter = after
        best = i
      }
    })
    if (best < 0) break
    alloc[best] = (alloc[best] as number) + 1
  }
  return alloc
}

function solvable(state: RepairState): boolean {
  let s = state
  while (s.status === 'playing') s = applyRepair(s, greedyAllocation(s))
  return s.status === 'won'
}

export function createRepair(seed: number, options: RepairOptions): RepairState {
  const rng = createRng(seed)
  const base = {
    kind: 'repair' as const,
    systems: Array.from({ length: SYSTEMS }, () => START_LEVEL),
    maxLevel: MAX_LEVEL,
    round: 0,
    parts: BASE_PARTS + options.bonusParts,
    status: 'playing' as const,
  }
  // 解けない組み合わせが出たら作り直す（上限付き）。最後は易しい予定に落とす。
  for (let i = 0; i < MAX_TRIES; i++) {
    const candidate: RepairState = { ...base, schedule: makeSchedule(rng, options.difficulty) }
    if (solvable({ ...candidate, parts: BASE_PARTS })) return candidate
  }
  return { ...base, schedule: makeSchedule(rng, 1) }
}

function isValidAllocation(state: RepairState, alloc: readonly number[]): boolean {
  if (alloc.length !== state.systems.length) return false
  if (!alloc.every((a) => Number.isInteger(a) && a >= 0)) return false
  return alloc.reduce((sum, a) => sum + a, 0) <= state.parts
}

export function applyRepair(state: RepairState, alloc: readonly number[]): RepairState {
  if (state.status !== 'playing' || !isValidAllocation(state, alloc)) return state
  const damage = state.schedule[state.round] ?? []
  const systems = state.systems.map(
    (level, i) => Math.min(state.maxLevel, level + (alloc[i] as number)) - (damage[i] ?? 0),
  )
  const round = state.round + 1
  const status = systems.some((l) => l <= 0) ? 'lost' : round >= state.schedule.length ? 'won' : 'playing'
  return { ...state, systems, round, status }
}
