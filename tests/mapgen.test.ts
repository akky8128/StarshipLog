import { describe, expect, it } from 'vitest'
import { loadGameData } from '../src/data/index'
import type { PlaceInfo } from '../src/data/gameData'
import { areaFor, type Area } from '../src/engine/area'
import { generateArea } from '../src/engine/mapgen'
import { keyOf, walkDistances } from '../src/engine/mapgenKit'
import { tileOf } from '../src/engine/tiles'
import { fixtureData } from './fixture'

const data = fixtureData()
const real = loadGameData()
/** 収録したすべての場所で何十枚も地図を作るので、時間の上限を長くする（カバレッジ計測中は遅い） */
const MANY_MAPS_TIMEOUT_MS = 30_000

function placeOf(id: string, source = data): PlaceInfo {
  return source.places[id] as PlaceInfo
}

/** 物（船・店・人）と目印の場所を置いても、どれにも歩いて近づけるか */
function allReachable(area: Area): boolean {
  const points = [...area.objects, ...Object.values(area.slots)]
  const grid = area.rows.map((r) => [...r])
  const dist = walkDistances(grid, area.start, new Set(points.map((p) => keyOf(p.x, p.y))))
  const steps = [
    [0, 1],
    [0, -1],
    [1, 0],
    [-1, 0],
  ] as const
  return points.every((p) => steps.some(([dx, dy]) => dist.has(keyOf(p.x + dx, p.y + dy))))
}

function checkArea(area: Area, place: PlaceInfo): void {
  const width = area.rows[0]?.length ?? 0
  expect(area.rows.every((r) => r.length === width)).toBe(true)
  expect(tileOf(area.rows, area.start.x, area.start.y)?.walkable).toBe(true)
  const ship = area.objects.find((o) => o.kind === 'ship')
  expect(ship).toBeDefined()
  expect(Math.abs((ship?.x ?? 0) - area.start.x) + Math.abs((ship?.y ?? 0) - area.start.y)).toBe(1)
  expect(area.objects.some((o) => o.kind === 'shop')).toBe((place.shop ?? []).length > 0)
  const slots = Object.values(area.slots)
  expect(new Set(slots.map((s) => keyOf(s.x, s.y))).size).toBe(3)
  slots.forEach((s, i) => {
    expect(tileOf(area.rows, s.x, s.y)?.walkable).toBe(true)
    expect(s.name).toBe(place.spots[i])
  })
  expect(allReachable(area)).toBe(true)
}

describe('地上の地図の自動生成', () => {
  it.each(['a_port', 'a_rock', 'b_wreck'])('%s：どのシードでも、船・店・目印・人のすべてに歩いてたどり着ける', (id) => {
    const place = placeOf(id)
    for (let seed = 0; seed < 120; seed++) checkArea(generateArea(place, seed), place)
  })

  it('収録したすべての場所で、たいていは作り直しの広場に頼らずに地図ができる', () => {
    Object.values(real.places).forEach((place) => {
      let fallbacks = 0
      for (let seed = 0; seed < 60; seed++) {
        const area = generateArea(place, seed * 7919)
        checkArea(area, place)
        if (area.rows[0]?.length === 20) fallbacks++
      }
      expect(fallbacks, place.id).toBeLessThanOrEqual(3)
    })
  }, MANY_MAPS_TIMEOUT_MS)

  it('同じシードなら同じ地図、違うシードなら違う地図になる', () => {
    const place = placeOf('a_rock')
    expect(generateArea(place, 42).rows).toEqual(generateArea(place, 42).rows)
    expect(generateArea(place, 42).rows).not.toEqual(generateArea(place, 43).rows)
  })

  it('屋外の地図には、空気のある基地（扉と床）と危険な地形がある。屋内の駅はどこでも酸素が減らない', () => {
    const outdoor = generateArea(placeOf('a_rock'), 5)
    expect(outdoor.safeAll).toBe(false)
    expect(outdoor.rows.join('')).toContain('+')
    expect(outdoor.rows.join('')).toContain('%')
    expect(tileOf(outdoor.rows, outdoor.start.x, outdoor.start.y)?.safe).toBe(true)
    expect(generateArea(placeOf('a_port'), 5).safeAll).toBe(true)
    expect(generateArea(placeOf('b_wreck'), 5).safeAll).toBe(false)
  })

  it('周の地図は、同じ周の同じ場所なら使い回す', () => {
    const place = placeOf('a_port')
    expect(areaFor(9, place)).toBe(areaFor(9, place))
    expect(areaFor(10, place).rows).not.toEqual(areaFor(9, place).rows)
  })
})

describe('地図の控えと、作れない時', () => {
  it('人が多すぎて置ききれなくても、人を置かない広場にして降りられるようにする', () => {
    const place = placeOf('a_rock')
    const people = Array.from({ length: 60 }, (_, i) => ({ id: `p${i}`, glyph: '人', kind: 'npc' as const, scene: 'sh_clerk' }))
    const area = generateArea({ ...place, people }, 3)
    expect(area.objects.some((o) => o.kind === 'npc')).toBe(false)
    expect(area.objects.some((o) => o.kind === 'ship')).toBe(true)
  })

  it('同じ場所と周なら同じ地図を返し、場所の定義が変われば作り直す', () => {
    const place = placeOf('a_port')
    expect(areaFor(5, place)).toBe(areaFor(5, place))
    expect(areaFor(5, { ...place })).not.toBe(areaFor(5, place))
    expect(areaFor(5, { ...place }).rows).toEqual(areaFor(5, place).rows)
  })
})
