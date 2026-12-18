import { describe, expect, it } from 'vitest'
import { createRun } from '../src/engine/run'
import { autoplay, estimateMinutes } from './bot'
import { fixtureData } from './fixture'

const data = fixtureData()

describe('自動プレイヤー（テスト用データ）', () => {
  it('結末までたどり着く', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const { state, stuck, stats } = autoplay(data, createRun('ソラ', seed, data, 'trip', 'pilot'), seed)
      expect(stuck, `seed ${seed}`).toBeNull()
      expect(state.mode).toEqual({ kind: 'ending', ending: 'trip_end' })
      expect(stats.travels).toBe(2)
      expect(stats.unfilled).toEqual([])
      expect(estimateMinutes(stats)).toBeGreaterThan(0)
    }
  })
})
