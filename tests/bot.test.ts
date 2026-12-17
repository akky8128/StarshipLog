import { describe, expect, it } from 'vitest'
import { createRun } from '../src/engine/run'
import { autoplay, estimateMinutes } from './bot'
import { fixtureData } from './fixture'

const data = fixtureData()

describe('自動プレイヤー（テスト用データ）', () => {
  it('結末までたどり着く', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const { state, stuck, stats } = autoplay(data, createRun('ソラ', seed, data), seed)
      expect(stuck, `seed ${seed}`).toBeNull()
      expect(state.mode.kind).toBe('ending')
      expect(stats.flightSec).toBeGreaterThan(0)
      expect(estimateMinutes(stats)).toBeGreaterThan(0)
    }
  })
})
