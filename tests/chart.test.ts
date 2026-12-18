import { describe, expect, it } from 'vitest'
import { loadGameData } from '../src/data'
import { orbitRank, starChart } from '../src/engine/chart'

const data = loadGameData()

describe('星系と惑星の図', () => {
  it('軌道の番目は、恒星に近い軌道から数える（同じ軌道は同じ番目）', () => {
    expect(orbitRank(data, 'luna_port')).toBe(1)
    expect(orbitRank(data, 'earth')).toBe(1)
    expect(orbitRank(data, 'mars_town')).toBe(2)
    expect(orbitRank(data, 'titan_lake')).toBe(5)
  })

  it('航海日誌：降り立った星系と場所だけを載せる', () => {
    const chart = starChart(data, { systems: ['sol'], places: ['luna_port'] }, false)
    expect(chart.map((s) => s.id)).toEqual(['sol'])
    expect(chart[0]?.places.map((p) => p.id)).toEqual(['luna_port'])
    expect(chart[0]?.places[0]).toMatchObject({ name: '月面港', rank: 1, known: true })
  })

  it('記録：まだ訪れていない星系と場所も、名前を伏せた影として載せる', () => {
    const chart = starChart(data, { systems: ['sol'], places: ['luna_port'] }, true)
    expect(chart.map((s) => s.id)).toEqual(['sol', 'lux', 'hespera', 'nyx', 'erebus'])
    const nyx = chart.find((s) => s.id === 'nyx')
    expect(nyx).toMatchObject({ known: false, name: null, desc: null })
    expect(nyx?.places.every((p) => !p.known && p.name === null && p.desc === null)).toBe(true)
    const mars = chart.find((s) => s.id === 'sol')?.places.find((p) => p.id === 'mars_town')
    expect(mars).toMatchObject({ known: false, name: null, rank: 2 })
  })

  it('太陽系からの距離（光年）を添える', () => {
    const chart = starChart(data, { systems: ['sol', 'lux'], places: [] }, false)
    expect(chart.find((s) => s.id === 'sol')?.ly).toBe(0)
    expect(chart.find((s) => s.id === 'lux')?.ly).toBe(5.8)
  })
})
