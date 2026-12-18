import { describe, expect, it } from 'vitest'
import { loadGameData } from '../src/data/index'
import { validateData } from '../src/data/validate'
import { createRun } from '../src/engine/run'
import { autoplay, estimateMinutes, type BotResult } from './bot'

declare const process: { env: Record<string, string | undefined> }

/**
 * ONLY=<id>,… を付けて実行すると、そのシナリオ・イベントだけを調べる。
 * シナリオだけを書いた時は道中イベントをすべて読むが、イベントの結びは、すべてのシナリオを遊ぶか、
 * イベントを名指しした時だけ確かめる（1つのシナリオの航路では行けない星系のイベントもあるため）。
 */
const only = process.env['ONLY']?.split(',').filter(Boolean)
const data = loadGameData(only)
const checksEvents = !only || only.some((id) => data.events[id] !== undefined)
const scenarios = Object.values(data.scenarios)
const SEEDS_PER_SCENARIO = 80
/** たくさんの周を実際に遊ぶので、最初に遊ぶ検査だけ時間の上限を長くする */
const AUTOPLAY_TIMEOUT_MS = 60_000

interface Play {
  readonly scenario: string
  readonly seed: number
  readonly result: BotResult
}

let cache: Play[] | null = null
/** 自動プレイの結果（重いので1度だけ遊ぶ）。シナリオごとに、合う職業を順に使う。 */
function plays(): Play[] {
  cache ??= scenarios.flatMap((s) =>
    Array.from({ length: SEEDS_PER_SCENARIO }, (_, i) => {
      const seed = i * 7919 + 13
      const job = s.jobs[i % s.jobs.length] as string
      return { scenario: s.id, seed, result: autoplay(data, createRun('テスト', seed, data, s.id, job), seed) }
    }),
  )
  return cache
}

const mine = (id: string) => plays().filter((p) => p.scenario === id)

describe(`シナリオの検査（${only?.join(',') ?? 'すべて'}）`, () => {
  it('シナリオが読み込まれている', () => {
    expect(scenarios.length).toBeGreaterThan(0)
  })

  it('検証で矛盾が見つからない', () => {
    const problems = validateData(data)
    expect(only ? problems.filter((p) => !p.startsWith('職業 ')) : problems).toEqual([])
  })
})

describe(`自動プレイ（${only?.join(',') ?? 'すべて'}）`, () => {
  it('どの周も行き止まりにならず、結末にたどり着く', () => {
    const stuck = plays()
      .filter((p) => p.result.stuck !== null)
      .map((p) => ({ scenario: p.scenario, seed: p.seed, chapter: p.result.state.chapter, stuck: p.result.stuck }))
    expect(stuck.slice(0, 5)).toEqual([])
  }, AUTOPLAY_TIMEOUT_MS)

  it('画面に出た文に、埋まらない差し込み語が残らない', () => {
    const leftovers = new Set(plays().flatMap((p) => p.result.stats.unfilled))
    expect([...leftovers].slice(0, 10)).toEqual([])
  })

  it('悲しい結末（回り道の上限）は1割未満', () => {
    scenarios.forEach((s) => {
      const lost = mine(s.id).filter((p) => p.result.state.mode.kind === 'ending' && p.result.state.mode.ending === data.world.mishaps.ending).length
      expect(lost / SEEDS_PER_SCENARIO, `${s.id}: ${lost}/${SEEDS_PER_SCENARIO}`).toBeLessThan(0.1)
    })
  })

  it('シナリオのすべての結末に、いずれかの周でたどり着ける', () => {
    scenarios.forEach((s) => {
      const reached = new Set(mine(s.id).flatMap((p) => (p.result.state.mode.kind === 'ending' ? [p.result.state.mode.ending] : [])))
      expect(s.endings.map((e) => e.id).filter((id) => !reached.has(id)), s.id).toEqual([])
    })
  })

  it('道中のイベントのすべての結びに、いずれかの周でたどり着ける', () => {
    if (scenarios.length === 0 || !checksEvents) return
    const reached = new Set(plays().flatMap((p) => Object.values(p.result.state.resolved)))
    const missing = Object.keys(data.outcomes).filter((id) => !reached.has(id))
    expect(missing).toEqual([])
  })

  it('1周の長さの見積もりが、およそ20分（15〜30分）', () => {
    scenarios.forEach((s) => {
      const done = mine(s.id).filter((p) => p.result.stuck === null)
      const minutes = done.map((p) => estimateMinutes(p.result.stats))
      const avg = minutes.reduce((a, b) => a + b, 0) / Math.max(1, minutes.length)
      const pages = done.reduce((a, p) => a + p.result.stats.pages, 0) / Math.max(1, done.length)
      const label = `${s.id}: 平均${avg.toFixed(1)}分、${pages.toFixed(0)}ページ`
      expect(avg, label).toBeGreaterThanOrEqual(15)
      expect(avg, label).toBeLessThanOrEqual(30)
    })
  })
})
