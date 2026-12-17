import { describe, expect, it } from 'vitest'
import { loadGameData } from '../src/data/index'
import { validateData } from '../src/data/validate'
import { createRun } from '../src/engine/run'
import { autoplay, estimateMinutes, type BotResult } from './bot'

declare const process: { env: Record<string, string | undefined> }

/** STORY=<id> を付けて実行すると、その物語だけを調べる（執筆中の他の物語に左右されない） */
const only = process.env['STORY']
const data = loadGameData(only ? [only] : undefined)
const SEEDS = Array.from({ length: 240 }, (_, i) => i * 7919 + 13)
/** 240周を実際に遊ぶので、最初に遊ぶ検査だけ時間の上限を長くする */
const AUTOPLAY_TIMEOUT_MS = 30_000
const DEATHS = new Set([...Object.values(data.world.deathEndings), 'death_adrift'])

let cache: BotResult[] | null = null
/** 自動プレイの結果（重いので1度だけ遊ぶ） */
function plays(): BotResult[] {
  cache ??= SEEDS.map((seed) => autoplay(data, createRun('テスト', seed, data), seed))
  return cache
}

describe(`物語の検査（${only ?? 'すべて'}）`, () => {
  it('物語が読み込まれている', () => {
    expect(Object.keys(data.stories).length).toBeGreaterThan(0)
    if (only) expect(Object.keys(data.stories)).toEqual([only])
  })

  it('検証で矛盾が見つからない', () => {
    expect(validateData(data)).toEqual([])
  })

  it('どのシードでも星域に物語の場面を置ける', () => {
    SEEDS.forEach((seed) => {
      expect(() => createRun('テスト', seed, data), `seed ${seed}`).not.toThrow()
    })
  })
})

describe(`自動プレイ（${only ?? 'すべて'}）`, () => {
  it('どの周も行き止まりにならず、結末にたどり着く', () => {
    const stuck = plays()
      .map((r, i) => ({ seed: SEEDS[i], story: r.state.setup.story, chapter: r.state.chapter, stuck: r.stuck }))
      .filter((r) => r.stuck !== null)
    expect(stuck.slice(0, 5)).toEqual([])
  }, AUTOPLAY_TIMEOUT_MS)

  it('画面に出た文に、埋まらない差し込み語（{place:…} など）が残らない', () => {
    const leftovers = new Set(plays().flatMap((r) => r.stats.unfilled))
    expect([...leftovers].slice(0, 10)).toEqual([])
  })

  it('死にすぎない（死の結末は15%未満）', () => {
    Object.keys(data.stories).forEach((story) => {
      const mine = plays().filter((r) => r.state.setup.story === story)
      const deaths = mine.filter((r) => r.state.mode.kind === 'ending' && DEATHS.has(r.state.mode.ending)).length
      expect(deaths / Math.max(1, mine.length), `${story}: ${deaths}/${mine.length}`).toBeLessThan(0.15)
    })
  })

  it('死以外のすべての結末に、いずれかの周でたどり着ける', () => {
    Object.values(data.stories).forEach((story) => {
      const reached = new Set(
        plays().flatMap((r) => (r.state.mode.kind === 'ending' && r.state.setup.story === story.id ? [r.state.mode.ending] : [])),
      )
      const missing = story.endings.map((e) => e.id).filter((id) => !reached.has(id))
      expect(missing, story.id).toEqual([])
    })
  })

  it('章の進み方が周によって変わる', () => {
    Object.keys(data.stories).forEach((story) => {
      const paths = new Set(plays().filter((r) => r.state.setup.story === story).map((r) => r.path.join('>')))
      expect(paths.size, story).toBeGreaterThan(1)
    })
  })

  it('1周の長さの見積もりが20分以上', () => {
    Object.keys(data.stories).forEach((story) => {
      const mine = plays().filter((r) => r.state.setup.story === story && r.stuck === null)
      const minutes = mine.map((r) => estimateMinutes(r.stats))
      const avg = minutes.reduce((a, b) => a + b, 0) / Math.max(1, minutes.length)
      const pages = mine.reduce((a, r) => a + r.stats.pages, 0) / Math.max(1, mine.length)
      expect(avg, `${story}: 平均${avg.toFixed(1)}分、${pages.toFixed(0)}ページ`).toBeGreaterThanOrEqual(20)
    })
  })
})
