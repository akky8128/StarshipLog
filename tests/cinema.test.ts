import { describe, expect, it } from 'vitest'
import { SHOT_MS, captionOf, shotsFor } from '../src/ui/cinema'
import { fixtureData, startRun } from './fixture'

const data = fixtureData()

describe('移動のアニメーション', () => {
  const ground = startRun(data)
  const orbit = { ...ground, landed: false, mode: { kind: 'route' as const } }
  const next = ground.setup.route.nodes.find((n) => n.layer === 1)
  if (!next) throw new Error('no next node')
  const far = data.places[next.place]?.system !== data.places[ground.setup.route.nodes[0]?.place ?? '']?.system

  it('地上から宇宙へ出れば離陸、宇宙から降りれば着陸', () => {
    expect(shotsFor(ground, orbit, data).map((s) => s.kind)).toEqual(['takeoff'])
    expect(shotsFor(orbit, ground, data).map((s) => s.kind)).toEqual(['landing'])
  })

  it('寄港地が変われば移動。星系をまたげば跳躍。着いてすぐ降りれば続けて着陸', () => {
    const arrived = { ...ground, node: next.id }
    const kinds = shotsFor(orbit, arrived, data).map((s) => s.kind)
    expect(kinds).toEqual([far ? 'jump' : 'hop', 'landing'])
    const inTransit = { ...orbit, node: next.id, arriving: true, mode: { kind: 'scene' as const, scene: 'sh_clerk' } }
    expect(shotsFor(orbit, inTransit, data).map((s) => s.kind)).toEqual([far ? 'jump' : 'hop'])
  })

  it('地上を歩くだけなら何も流さない', () => {
    expect(shotsFor(ground, { ...ground, x: ground.x + 1 }, data)).toEqual([])
  })

  it('長さは、離着陸と星系の中は約2秒、跳躍は4秒半', () => {
    expect(SHOT_MS.takeoff).toBe(2000)
    expect(SHOT_MS.hop).toBe(2000)
    expect(SHOT_MS.landing).toBe(2000)
    expect(SHOT_MS.jump).toBe(4500)
  })

  it('字幕に、行き先や離れる場所の名前を出す', () => {
    const [shot] = shotsFor(ground, orbit, data)
    if (!shot) throw new Error('no shot')
    expect(captionOf(shot)).toContain(data.places[ground.setup.route.nodes[0]?.place ?? '']?.name ?? '?')
  })
})
