import { describe, expect, it } from 'vitest'
import { applyEffects } from '../src/engine/effects'
import { reduce } from '../src/engine/game'
import { recallCards, shipmate } from '../src/engine/recall'
import { createRun } from '../src/engine/run'
import type { RunState } from '../src/engine/state'
import { fixtureData } from './fixture'

const data = fixtureData()

function ended(): RunState {
  const start = createRun('ソラ', 1, data)
  const awake = reduce(start, { type: 'choose', index: 0 }, data)
  const bridge = reduce({ ...awake, mode: { kind: 'scene', scene: 'test_bridge' } }, { type: 'choose', index: 0 }, data)
  return applyEffects({ ...bridge, counters: { trust: 2 } }, [{ leave: 'rio' }, { ending: 'test_good' }], data)
}

describe('結末の回想', () => {
  it('選んだことを順に、次に出会った人を1枚ずつ並べる', () => {
    const cards = recallCards(ended(), data)
    expect(cards.map((c) => c.kind)).toEqual(['choice', 'person'])
    const [choice, person] = cards
    expect(choice?.kind === 'choice' && choice.entry.choice).toBe('日誌を取る')
    expect(person).toEqual({
      kind: 'person',
      id: 'rio',
      name: 'リオ',
      role: '仲間',
      line: 'リオは笑っていた。',
      look: 'human',
      color: '#c84',
      left: true,
    })
  })

  it('出会っていない人は出ない', () => {
    const run = { ...ended(), met: [] }
    expect(recallCards(run, data).some((c) => c.kind === 'person')).toBe(false)
  })
})

describe('船内の絵の仲間', () => {
  it('出会っていて、去っていない仲間だけが座る', () => {
    const start = createRun('ソラ', 1, data)
    expect(shipmate(start, data)).toBeNull()
    const met = reduce(start, { type: 'choose', index: 0 }, data)
    expect(shipmate(met, data)).toEqual({ id: 'rio', look: 'human', color: '#c84' })
    expect(shipmate(applyEffects(met, [{ leave: 'rio' }], data), data)).toBeNull()
  })
})
