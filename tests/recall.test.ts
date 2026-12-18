import { describe, expect, it } from 'vitest'
import { recallCards, shipmate } from '../src/engine/recall'
import { reduce } from '../src/engine/game'
import { createRun } from '../src/engine/run'
import { fixtureData } from './fixture'

const data = fixtureData()

describe('結末の回想', () => {
  it('選んだことを順に、次に出会った人々（シナリオとイベントの人物）を出す', () => {
    const start = createRun('ソラ', 1, data, 'trip', 'pilot')
    const met = reduce(start, { type: 'choose', index: 0 }, data)
    const run = { ...met, met: [...met.met, 'ev_test_voice'], log: [{ text: '旅立ちを決めた', choice: '出発する', quote: null, place: 'station' as const, area: 'a_port', side: false }] }
    const cards = recallCards(run, data)
    expect(cards.map((c) => c.kind)).toEqual(['choice', 'person', 'person'])
    const people = cards.flatMap((c) => (c.kind === 'person' ? [c.name] : []))
    expect(people).toEqual(['リオ', 'ノア'])
  })

  it('同乗する人物は、出会っていて去っていなければ船内に座る', () => {
    const start = createRun('ソラ', 1, data, 'trip', 'pilot')
    expect(shipmate(start, data)).toBeNull()
    const met = reduce(start, { type: 'choose', index: 0 }, data)
    expect(shipmate(met, data)?.id).toBe('trip_mate')
    expect(shipmate({ ...met, left: ['trip_mate'] }, data)).toBeNull()
  })
})
