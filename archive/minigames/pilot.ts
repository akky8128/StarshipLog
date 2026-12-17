import { createRng } from '../engine/rng'
import type { Difficulty, PilotState } from './types'

const LANES = 5
const TURNS: Record<Difficulty, number> = { 1: 10, 2: 12, 3: 14 }
/** 1列あたりの障害物の数の範囲 */
const DENSITY: Record<Difficulty, readonly [number, number]> = { 1: [1, 2], 2: [2, 3], 3: [2, 3] }
const BASE_SHIELDS = 2

export interface PilotOptions {
  readonly difficulty: Difficulty
  readonly bonusShields: number
}

function expand(lanes: ReadonlySet<number>): Set<number> {
  const result = new Set<number>()
  lanes.forEach((l) => {
    for (const d of [-1, 0, 1]) {
      const n = l + d
      if (n >= 0 && n < LANES) result.add(n)
    }
  })
  return result
}

/** 1手で1レーンずつしか動けない前提で、無傷で抜けられる道があるか */
export function hasSafePath(rows: readonly (readonly boolean[])[], startLane: number): boolean {
  let reachable: Set<number> = new Set([startLane])
  for (const row of rows) {
    const next = new Set([...expand(reachable)].filter((l) => !row[l]))
    if (next.size === 0) return false
    reachable = next
  }
  return true
}

function makeRow(rng: ReturnType<typeof createRng>, difficulty: Difficulty, reachable: ReadonlySet<number>): boolean[] {
  const [min, max] = DENSITY[difficulty]
  const count = rng.int(min, max)
  const row = Array.from({ length: LANES }, () => false)
  for (let i = 0; i < count; i++) row[rng.int(0, LANES - 1)] = true
  const candidates = [...expand(reachable)]
  if (candidates.every((l) => row[l])) {
    row[candidates[rng.int(0, candidates.length - 1)] as number] = false
  }
  return row
}

export function createPilot(seed: number, options: PilotOptions): PilotState {
  const rng = createRng(seed)
  const startLane = Math.floor(LANES / 2)
  const rows: boolean[][] = []
  let reachable: Set<number> = new Set([startLane])
  for (let i = 0; i < TURNS[options.difficulty]; i++) {
    const row = makeRow(rng, options.difficulty, reachable)
    rows.push(row)
    reachable = new Set([...expand(reachable)].filter((l) => !row[l]))
  }
  return {
    kind: 'pilot',
    lanes: LANES,
    lane: startLane,
    rows,
    turn: 0,
    hits: 0,
    shields: BASE_SHIELDS + options.bonusShields,
    status: 'playing',
  }
}

export function stepPilot(state: PilotState, delta: -1 | 0 | 1): PilotState {
  if (state.status !== 'playing') return state
  const lane = Math.max(0, Math.min(state.lanes - 1, state.lane + delta))
  const row = state.rows[state.turn] ?? []
  const hits = state.hits + (row[lane] ? 1 : 0)
  const turn = state.turn + 1
  const status = hits > state.shields ? 'lost' : turn >= state.rows.length ? 'won' : 'playing'
  return { ...state, lane, hits, turn, status }
}
