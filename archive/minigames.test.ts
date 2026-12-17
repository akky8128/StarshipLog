import { describe, expect, it } from 'vitest'
import { createCipher, guessCipher, scoreGuess } from '../src/minigames/cipher'
import { createPilot, stepPilot, hasSafePath } from '../src/minigames/pilot'
import type { PilotState } from '../src/minigames/types'
import { applyRepair, createRepair, greedyAllocation } from '../src/minigames/repair'

describe('解読（cipher）', () => {
  it('採点は位置と記号の一致を数える', () => {
    expect(scoreGuess([0, 1, 2, 3], [0, 1, 2, 3])).toEqual({ exact: 4, near: 0 })
    expect(scoreGuess([0, 1, 2, 3], [3, 2, 1, 0])).toEqual({ exact: 0, near: 4 })
    expect(scoreGuess([0, 0, 1, 1], [0, 1, 0, 5])).toEqual({ exact: 1, near: 2 })
    expect(scoreGuess([5, 5, 5, 5], [0, 1, 2, 3])).toEqual({ exact: 0, near: 0 })
  })

  it('難易度と解読機で試行回数が変わる', () => {
    expect(createCipher(1, { difficulty: 1, bonusAttempts: 0, revealFirst: false }).attemptsLeft).toBe(10)
    expect(createCipher(1, { difficulty: 3, bonusAttempts: 2, revealFirst: false }).attemptsLeft).toBe(9)
  })

  it('正解すると勝ち、試行回数を使い切ると負け', () => {
    const game = createCipher(5, { difficulty: 3, bonusAttempts: 0, revealFirst: true })
    expect(game.hint).toEqual({ position: 0, symbol: game.code[0] })
    const won = guessCipher(game, game.code)
    expect(won.status).toBe('won')

    const wrong = game.code.map((s) => (s + 1) % 6)
    let lost = game
    while (lost.status === 'playing') lost = guessCipher(lost, wrong)
    expect(lost.status).toBe('lost')
    expect(lost.history.length).toBe(game.attemptsLeft)
  })

  it('不正な推測は状態を変えない', () => {
    const game = createCipher(5, { difficulty: 1, bonusAttempts: 0, revealFirst: false })
    expect(guessCipher(game, [0, 1])).toBe(game)
    expect(guessCipher(game, [0, 1, 2, 9])).toBe(game)
  })
})

describe('操縦（pilot）', () => {
  it('どのシードでも必ず避けきれる道がある', () => {
    for (let seed = 0; seed < 300; seed++) {
      for (const difficulty of [1, 2, 3] as const) {
        const game = createPilot(seed, { difficulty, bonusShields: 0 })
        expect(hasSafePath(game.rows, game.lane)).toBe(true)
      }
    }
  })

  it('障害物に当たると被弾し、耐久を超えると負け', () => {
    const game = { ...createPilot(1, { difficulty: 1, bonusShields: 0 }), shields: 0 }
    const blocked = game.rows.map(() => [true, true, true, true, true])
    const lost = stepPilot({ ...game, rows: blocked }, 0)
    expect(lost.hits).toBe(1)
    expect(lost.status).toBe('lost')
  })

  it('最後の列まで耐えれば勝ち', () => {
    const base = createPilot(2, { difficulty: 1, bonusShields: 0 })
    const open = base.rows.map(() => [false, false, false, false, false])
    let game: PilotState = { ...base, rows: open }
    while (game.status === 'playing') game = stepPilot(game, 0)
    expect(game.status).toBe('won')
    expect(game.turn).toBe(open.length)
  })

  it('端より外には動かない', () => {
    const base = createPilot(3, { difficulty: 1, bonusShields: 0 })
    const open = base.rows.map(() => [false, false, false, false, false])
    let game: PilotState = { ...base, rows: open, lane: 0 }
    game = stepPilot(game, -1)
    expect(game.lane).toBe(0)
  })
})

describe('修理（repair）', () => {
  it('どのシードでも、ていねいに配分すれば耐えきれる', () => {
    for (let seed = 0; seed < 300; seed++) {
      for (const difficulty of [1, 2, 3] as const) {
        let game = createRepair(seed, { difficulty, bonusParts: 0 })
        while (game.status === 'playing') game = applyRepair(game, greedyAllocation(game))
        expect(game.status).toBe('won')
      }
    }
  })

  it('部品の数を超える配分は受け付けない', () => {
    const game = createRepair(1, { difficulty: 1, bonusParts: 0 })
    expect(applyRepair(game, [3, 0, 0])).toBe(game)
    expect(applyRepair(game, [-1, 2, 1])).toBe(game)
    expect(applyRepair(game, [1, 1])).toBe(game)
  })

  it('どれかが0になると負け', () => {
    const game = createRepair(1, { difficulty: 1, bonusParts: 0 })
    const doomed = { ...game, systems: [1, 1, 1], schedule: game.schedule.map(() => [3, 3, 3]) }
    expect(applyRepair(doomed, [0, 0, 0]).status).toBe('lost')
  })

  it('修理しても最大値を超えない', () => {
    const game = createRepair(1, { difficulty: 1, bonusParts: 3 })
    const calm = { ...game, systems: [5, 5, 5], schedule: game.schedule.map(() => [0, 0, 0]) }
    expect(applyRepair(calm, [2, 2, 1]).systems).toEqual([5, 5, 5])
  })
})
