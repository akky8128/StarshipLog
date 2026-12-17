import { describe, expect, it } from 'vitest'
import { validateData } from '../src/data/validate'
import { reduce } from '../src/engine/game'
import { visibleObjects } from '../src/engine/map'
import { finishRunRecord, lastStory, startRunRecord, syncRecords, EMPTY_RECORDS } from '../src/engine/records'
import { chooseStory, createRun, createSetup, sanitizeName } from '../src/engine/run'
import { createRng } from '../src/engine/rng'
import { currentScene } from '../src/engine/scene'
import { shopProducts } from '../src/engine/shop'
import type { Action, RunState } from '../src/engine/state'
import { fixtureData, withPicks } from './fixture'

const data = fixtureData()

function play(state: RunState, ...actions: Action[]): RunState {
  return actions.reduce((s, a) => reduce(s, a, data), state)
}

const choose = (index: number): Action => ({ type: 'choose', index })

/** 開始場面を抜けて、漂流船の上に立った状態 */
function awake(identity = 'clone'): RunState {
  return play(withPicks(createRun('ソラ', 1, data), { identity }), choose(0))
}

/** 地上で、ある場所の隣まで瞬間移動する（テスト用） */
function standBeside(state: RunState, x: number, y: number): RunState {
  return { ...state, x, y: y + 1 }
}

describe('テスト用データ', () => {
  it('検証で問題が出ない', () => {
    expect(validateData(data)).toEqual([])
  })
})

describe('名前と周の作成', () => {
  it('名前は空白と制御文字を除き、8文字までにする', () => {
    expect(sanitizeName('  ソラ\u0000  ')).toBe('ソラ')
    expect(sanitizeName('あいうえおかきくけこ')).toBe('あいうえおかきく')
  })

  it('名前がないと始められない', () => {
    expect(() => createRun('   ', 1, data)).toThrow()
  })

  it('同じシードなら同じ星域と配置になる', () => {
    expect(createSetup(99, data)).toEqual(createSetup(99, data))
  })

  it('物語の場面は指定どおりの場所に置かれる', () => {
    for (let seed = 0; seed < 50; seed++) {
      const setup = createSetup(seed, data)
      const kindOf = (id: string) => setup.sector.pois.find((p) => p.id === id)?.kind
      expect(setup.beats['b_start']?.poi).toBe('hulk')
      expect(kindOf(setup.beats['b_planet']?.poi ?? '')).toBe('planet')
      expect(setup.beats['b_near']?.poi).toBe(setup.beats['b_planet']?.poi)
      expect(setup.beats['b_near']?.slot).not.toBe(setup.beats['b_planet']?.slot)
      expect(kindOf(setup.beats['b_signal']?.poi ?? '')).toBe('signal')
      expect(setup.beats['b_signal']?.slot).toBeNull()
    }
  })

  it('星域には開始地点・惑星・駅・信号・危険地帯が入る', () => {
    const { sector } = createSetup(3, data)
    const kinds = sector.pois.map((p) => p.kind).sort()
    // 信号は、物語の場面を置くぶん（1つ）＋ふつうの信号2つ
    expect(kinds).toEqual(['planet', 'signal', 'signal', 'signal', 'station', 'wreck'])
    expect(sector.hazards.map((h) => h.kind).sort()).toEqual(['asteroid', 'storm'])
  })

  it('最初は物語の開始場面から、開始地点の地上で始まる', () => {
    const run = createRun('ソラ', 1, data)
    expect(run.mode).toEqual({ kind: 'scene', scene: 'test_intro' })
    expect(run.poi).toBe('hulk')
    expect(run.chapter).toBe('c1')
    expect(run.items).toEqual({ tank: 1 })
    expect(run.stats.maxOxygen).toBe(50)
  })

  it('直前の物語は、他に物語があれば避ける', () => {
    const story = data.stories['test']
    const two = { ...data, stories: { ...data.stories, other: { ...(story as NonNullable<typeof story>), id: 'other' } } }
    for (let seed = 0; seed < 20; seed++) {
      expect(chooseStory(createRng(seed), two, 'test').id).toBe('other')
    }
    expect(chooseStory(createRng(1), data, 'test').id).toBe('test')
  })
})

describe('場面', () => {
  it('条件に合うページだけが、話し手つきで見える', () => {
    const clone = withPicks(createRun('ソラ', 1, data), { identity: 'clone' })
    const android = withPicks(clone, { identity: 'android' })
    expect(currentScene(clone, data)?.pages).toEqual([{ who: null, text: '目覚めた。' }])
    expect(currentScene(android, data)?.pages[1]).toEqual({ who: 'AI', text: '機械の声がする。' })
    expect(currentScene(clone, data)?.choices.map((c) => c.label)).toEqual(['起きる'])
  })

  it('選択肢を選ぶと効果が反映され、地上に戻る', () => {
    const run = awake()
    expect(run.mode).toEqual({ kind: 'explore' })
    expect(run.met).toEqual(['rio'])
  })

  it('条件が足りない選択肢は見えるが選べない', () => {
    const run = play({ ...awake(), mode: { kind: 'scene', scene: 'test_planet' } })
    const view = currentScene(run, data)
    expect(view?.choices[0]).toMatchObject({ label: '賄賂（お金100）', locked: true })
    expect(play(run, choose(0))).toBe(run)
  })

  it('鍵となった選択が記録に残る', () => {
    const run = play({ ...awake(), mode: { kind: 'scene', scene: 'test_bridge' } }, choose(0))
    expect(run.log.map((l) => l.text)).toEqual(['日誌を持ち出した'])
    expect(run.items['log']).toBe(1)
  })
})

describe('地上の物語の場面', () => {
  it('今の章の場面だけが地図に現れ、入ると済む', () => {
    const run = awake()
    const site = visibleObjects(run, data).find((o) => o.id === 'beat_b_start')
    expect(site).toBeDefined()
    const entered = play(standBeside(run, site?.x ?? 0, site?.y ?? 0), { type: 'move', dir: 'up' })
    expect(entered.mode).toEqual({ kind: 'scene', scene: 'test_bridge' })
    expect(visibleObjects(entered, data).some((o) => o.id === 'beat_b_start')).toBe(false)
  })

  it('keep の場面は、done されるまで残る。章が進むと次の場面が現れる', () => {
    const placement = createRun('ソラ', 1, data).setup.beats['b_planet']
    const run = { ...awake(), poi: placement?.poi ?? '', area: placement?.poi ?? '' }
    const site = visibleObjects(run, data).find((o) => o.id === 'beat_b_planet')
    const entered = play(standBeside(run, site?.x ?? 0, site?.y ?? 0), { type: 'move', dir: 'up' })
    const left = play(entered, choose(2))
    expect(visibleObjects(left, data).some((o) => o.id === 'beat_b_planet')).toBe(true)
    const done = play(entered, choose(1))
    expect(done.chapter).toBe('c2')
    expect(currentScene(done, data)?.pages[0]?.text).toMatch(/^次は正体不明の信号だ。$/)
    const after = play(done, choose(0))
    const ids = visibleObjects(after, data).map((o) => o.id)
    expect(ids).toContain('beat_b_near')
    expect(ids).not.toContain('beat_b_planet')
  })

  it('抽選に応じた場面に入り、判明した項目が記録される', () => {
    const base = withPicks({ ...awake(), chapter: 'c2' }, { identity: 'android' })
    const placement = base.setup.beats['b_near']
    const run = { ...base, poi: placement?.poi ?? '', area: placement?.poi ?? '' }
    const site = visibleObjects(run, data).find((o) => o.id === 'beat_b_near')
    const entered = play(standBeside(run, site?.x ?? 0, site?.y ?? 0), { type: 'move', dir: 'up' })
    expect(entered.mode).toEqual({ kind: 'scene', scene: 'test_truth_android' })
    expect(currentScene(entered, data)?.pages[0]?.text).toBe('あなたはアンドロイドだ。')
    expect(play(entered, choose(0)).learned).toEqual(['identity'])
  })
})

describe('地上の移動', () => {
  it('外を歩くと酸素が減り、危険な地形では傷を負う', () => {
    const run = { ...awake(), x: 3, y: 3 }
    const left = play(run, { type: 'move', dir: 'left' })
    expect(left.stats.oxygen).toBe(19)
    const hurt = play({ ...run, x: 2, y: 3 }, { type: 'move', dir: 'up' })
    expect(hurt.stats.hp).toBe(90)
    expect(hurt.message).toContain('毒ガス')
  })

  it('酸素が尽きると傷を負い、HPが尽きると酸素切れの結末', () => {
    const run = { ...awake(), x: 3, y: 3, stats: { ...awake().stats, oxygen: 0, hp: 5 } }
    const dead = play(run, { type: 'move', dir: 'left' })
    expect(dead.mode).toEqual({ kind: 'ending', ending: 'death_oxygen' })
  })

  it('船にぶつかると船内の場面、そこから宇宙へ飛び立てる', () => {
    const run = play({ ...awake(), x: 2, y: 3 }, { type: 'move', dir: 'left' })
    expect(run.mode).toEqual({ kind: 'scene', scene: 'test_ship' })
    const flown = play(run, choose(0))
    expect(flown.mode).toEqual({ kind: 'space' })
    expect(flown.poi).toBeNull()
    expect(flown.message).toContain('飛び立った')
  })
})

describe('船内の会話', () => {
  it('優先度の高い会話から引き、尽きたら静かな場面になる', () => {
    const run = play({ ...awake(), x: 2, y: 3 }, { type: 'move', dir: 'left' })
    const first = play(run, choose(1))
    expect(first.mode).toEqual({ kind: 'scene', scene: 'test_talk1' })
    const second = play(play(first, choose(0)), { type: 'move', dir: 'left' }, choose(1))
    expect(second.mode).toEqual({ kind: 'scene', scene: 'test_talk2' })
    const third = play(play(second, choose(0)), { type: 'move', dir: 'left' }, choose(1))
    expect(third.mode).toEqual({ kind: 'scene', scene: 'test_quiet' })
  })
})

describe('店と道具', () => {
  const inShop = (): RunState => ({ ...awake(), area: 'p1', poi: 'p1', mode: { kind: 'shop' } })

  it('燃料と酸素と道具を売り、お金が減る', () => {
    const products = shopProducts(inShop(), data)
    expect(products.map((p) => p.id)).toEqual(['tank', 'suit', 'fuel', 'oxygen'])
    const bought = play(inShop(), { type: 'buy', product: 'oxygen' }, { type: 'buy', product: 'fuel' })
    expect(bought.stats.oxygen).toBe(50)
    expect(bought.stats.fuel).toBe(50)
    expect(bought.stats.money).toBe(0)
    expect(shopProducts(bought, data).find((p) => p.id === 'tank')?.reason).toBe('お金が足りない')
  })

  it('閉じると地上に戻り、消耗品を使える', () => {
    const closed = play(inShop(), { type: 'close' })
    expect(closed.mode).toEqual({ kind: 'explore' })
    const used = play(closed, { type: 'use', item: 'tank' })
    expect(used.stats.oxygen).toBe(50)
    expect(used.items['tank']).toBeUndefined()
  })
})

describe('記録', () => {
  it('物語・判明した項目・結末・直前の物語を残す', () => {
    const run = { ...awake(), learned: ['identity'], discovered: ['swarm'] }
    const started = startRunRecord(EMPTY_RECORDS, run)
    expect(started.runs).toBe(1)
    expect(started.stories).toEqual(['test'])
    const synced = syncRecords(started, run)
    expect(synced.learned).toEqual(['identity:clone'])
    expect(syncRecords(synced, run)).toBe(synced)
    const finished = finishRunRecord(synced, run, 'test_good', '2026-12-16')
    expect(finished.endings).toEqual({ test_good: 1 })
    expect(lastStory(finished)).toBe('test')
    expect(lastStory(EMPTY_RECORDS)).toBeNull()
  })
})
