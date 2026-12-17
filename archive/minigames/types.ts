export type MinigameStatus = 'playing' | 'won' | 'lost'
export type Difficulty = 1 | 2 | 3

export interface CipherGuess {
  readonly guess: readonly number[]
  readonly exact: number
  readonly near: number
}

export interface CipherState {
  readonly kind: 'cipher'
  readonly code: readonly number[]
  readonly symbolCount: number
  readonly attemptsLeft: number
  readonly history: readonly CipherGuess[]
  readonly hint: { readonly position: number; readonly symbol: number } | null
  readonly status: MinigameStatus
}

export interface PilotState {
  readonly kind: 'pilot'
  readonly lanes: number
  readonly lane: number
  /** rows[i][lane] が true なら、その列のそのレーンに障害物がある */
  readonly rows: readonly (readonly boolean[])[]
  readonly turn: number
  readonly hits: number
  readonly shields: number
  readonly status: MinigameStatus
}

export interface RepairState {
  readonly kind: 'repair'
  readonly systems: readonly number[]
  readonly maxLevel: number
  /** schedule[round][system] がその回に受けるダメージ（事前に予告される） */
  readonly schedule: readonly (readonly number[])[]
  readonly round: number
  readonly parts: number
  readonly status: MinigameStatus
}

export type MinigameState = CipherState | PilotState | RepairState
