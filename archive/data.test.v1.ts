import { describe, expect, it } from 'vitest'
import { loadGameData } from '../src/data/index'
import { validateData } from '../src/data/validate'
import { createRun, createSetup } from '../src/engine/run'
import { autoplay } from './bot'

const data = loadGameData()
const SEEDS = Array.from({ length: 400 }, (_, i) => i * 7919 + 13)

function allowedEndings(identity: string): Set<string> {
  const finalScene = data.scenes[`final_${identity}`]
  const endings = (finalScene?.choices ?? []).flatMap((c) =>
    (c.effects ?? []).flatMap((e) => ('ending' in e ? [e.ending] : [])),
  )
  return new Set(endings)
}

describe('ゲームデータ', () => {
  it('検証で矛盾が見つからない', () => {
    expect(validateData(data)).toEqual([])
  })

  it('正体3種・歴史2通り・惑星3つがそろっている', () => {
    expect(data.world.identities).toHaveLength(3)
    expect(data.world.histories).toHaveLength(2)
    expect(data.world.planets).toHaveLength(3)
  })

  it('抽選で、すべての正体・歴史・相手・筋・始まりが出る', () => {
    const setups = SEEDS.map((s) => createSetup(s, data))
    const seen = (key: 'identity' | 'history' | 'alien' | 'persona' | 'route' | 'crisis'): number =>
      new Set(setups.map((s) => s[key])).size
    expect(seen('identity')).toBe(3)
    expect(seen('history')).toBe(2)
    expect(seen('alien')).toBe(3)
    expect(seen('persona')).toBe(3)
    expect(seen('route')).toBe(3)
    expect(seen('crisis')).toBe(3)
  })
})

describe('通しプレイ（自動）', () => {
  it('ミニゲームに勝ち続ければ、死なずに正体に合った結末へたどり着く', () => {
    SEEDS.forEach((seed) => {
      const { state } = autoplay(data, createRun('テスト', seed, data), { win: true, seed })
      expect(state.mode.kind, `seed ${seed}`).toBe('ending')
      if (state.mode.kind !== 'ending') return
      const ok = allowedEndings(state.setup.identity).has(state.mode.ending) || state.mode.ending === 'captured'
      expect(ok, `seed ${seed}: ${state.setup.identity} → ${state.mode.ending}`).toBe(true)
      expect(state.revealed, `seed ${seed}`).toBe(true)
    })
  })

  it('ミニゲームに負け続けても、行き止まりにならず何かの結末を迎える', () => {
    SEEDS.forEach((seed) => {
      const { state } = autoplay(data, createRun('テスト', seed, data), { win: false, seed })
      expect(state.mode.kind, `seed ${seed}`).toBe('ending')
    })
  })

  it('すべての結末に、いずれかの周でたどり着ける', () => {
    const reached = new Set<string>()
    SEEDS.forEach((seed) => {
      ;[true, false].forEach((win) => {
        const { state } = autoplay(data, createRun('テスト', seed, data), { win, seed: seed + (win ? 0 : 1) })
        if (state.mode.kind === 'ending') reached.add(state.mode.ending)
      })
    })
    // 死の結末はエンジンのテストで確かめる（自動プレイは休みながら進むため）
    const deaths = new Set(Object.values(data.world.deathEndings))
    const missing = Object.keys(data.endings).filter((id) => !reached.has(id) && !deaths.has(id))
    expect(missing).toEqual([])
  })

  it('1周の歩数は30分ほどで遊べる範囲に収まる', () => {
    const moves = SEEDS.slice(0, 60).map((seed) => autoplay(data, createRun('テスト', seed, data), { win: true, seed }).moves)
    const avg = moves.reduce((a, b) => a + b, 0) / moves.length
    expect(avg).toBeLessThan(400)
  })
})
