import { describe, expect, it } from 'vitest'
import type { Effect } from '../src/data/schema'
import { validateData } from '../src/data/validate'
import { placeholderSizes } from '../src/data/validateText'
import { check, checkPicksOnly } from '../src/engine/conditions'
import { applyEffects } from '../src/engine/effects'
import { reduce } from '../src/engine/game'
import { createRun, createSetup } from '../src/engine/run'
import type { Action, RunState } from '../src/engine/state'
import { buildContext, currentGoal, fill } from '../src/engine/text'
import { addScenes, editStory, fixtureData, withPicks } from './fixture'

const data = fixtureData()

function play(state: RunState, ...actions: Action[]): RunState {
  return actions.reduce((s, a) => reduce(s, a, data), state)
}

const choose = (index: number): Action => ({ type: 'choose', index })

/** 開始場面を抜けて、漂流船の上に立った状態 */
function awake(identity = 'clone'): RunState {
  return play(withPicks(createRun('ソラ', 1, data), { identity }), choose(0))
}

function inScene(state: RunState, scene: string): RunState {
  return { ...state, mode: { kind: 'scene', scene } }
}

/** 宇宙で、ある場所の真上に止まっている状態 */
function hovering(state: RunState, poiId: string): RunState {
  const poi = state.setup.sector.pois.find((p) => p.id === poiId)
  if (!poi) throw new Error(`場所がありません: ${poiId}`)
  return { ...state, poi: null, mode: { kind: 'space' }, ship: { x: poi.x, y: poi.y, vx: 0, vy: 0, angle: 0 } }
}

/** 星域に p1（店のある惑星）がある周 */
function runWithP1(): RunState {
  for (let seed = 1; seed < 200; seed++) {
    const run = play(createRun('ソラ', seed, data), choose(0))
    if (run.setup.sector.pois.some((p) => p.id === 'p1')) return run
  }
  throw new Error('p1 のある周が見つかりません')
}

describe('章の目的', () => {
  it('目的の文の差し込み語を埋める', () => {
    const s = { ...awake(), chapter: 'c2' }
    const signal = s.setup.sector.pois.find((p) => p.id === s.setup.beats['b_signal']?.poi)
    expect(currentGoal(s, data)).toBe(`${signal?.name}へ向かう`)
  })

  it('条件つきの候補から、合う最初のものを出す', () => {
    const s = awake()
    expect(currentGoal(s, data)).toBe('日誌を探す')
    expect(currentGoal({ ...s, items: { ...s.items, log: 1 } }, data)).toBe('船を調べる')
  })
})

describe('差し込み語', () => {
  it('物語の言葉（{kin}）は抽選結果で変わる', () => {
    expect(fill('{kin}に会う', buildContext(awake('clone'), data))).toBe('イオナに会う')
    expect(fill('{kin}に会う', buildContext(awake('android'), data))).toBe('トーマに会う')
  })

  it('数を文章に出せる。まだ無い数は0', () => {
    const s = { ...awake(), counters: { trust: 12 } }
    expect(fill('{counter:trust}人と{counter:none}人', buildContext(s, data))).toBe('12人と0人')
  })
})

describe('新しい条件', () => {
  it('場面を見たかどうかは、その場面を抜けた後から真になる', () => {
    const start = createRun('ソラ', 1, data)
    expect(check({ seen: 'test_intro' }, start)).toBe(false)
    const after = play(start, choose(0))
    expect(check({ seen: 'test_intro' }, after)).toBe(true)
    expect(check({ seen: 'test_intro', is: false }, after)).toBe(false)
  })

  it('人物が去ったか、戻ったか', () => {
    const s = awake()
    const left = applyEffects(s, [{ leave: 'rio' }], data)
    expect(check({ left: 'rio' }, s)).toBe(false)
    expect(check({ left: 'rio' }, left)).toBe(true)
    expect(check({ left: 'rio' }, applyEffects(left, [{ rejoin: 'rio' }], data))).toBe(false)
  })
})

describe('新しい効果', () => {
  it('条件つきの効果は、条件で then と else を分ける', () => {
    const effect: Effect = { if: { flag: 'rich' }, then: [{ stat: 'money', add: 10 }], else: [{ stat: 'money', add: -10 }] }
    const s = awake()
    expect(applyEffects({ ...s, flags: { rich: true } }, [effect], data).stats.money).toBe(s.stats.money + 10)
    expect(applyEffects(s, [effect], data).stats.money).toBe(s.stats.money - 10)
  })

  it('運の効果は、周ごとの乱数で成否が分かれ、乱数を1つ使う', () => {
    const effect: Effect = { chance: 0.5, then: [{ flag: 'win' }], else: [{ flag: 'lose' }] }
    const results = Array.from({ length: 40 }, (_, seed) => {
      const s = { ...awake(), seed }
      const after = applyEffects(s, [effect], data)
      expect(after.nonce).toBe(s.nonce + 1)
      return after.flags['win'] === true
    })
    expect(results).toContain(true)
    expect(results).toContain(false)
  })

  it('goto で別の場面へ移る', () => {
    const s = play(inScene(awake(), 'test_quiet'), choose(1))
    expect(s.mode).toEqual({ kind: 'scene', scene: 'test_ship' })
  })

  it('数に下限・上限をつけられる', () => {
    const s = { ...awake(), counters: { trust: 1 } }
    expect(applyEffects(s, [{ counter: 'trust', add: -5, min: 0 }], data).counters['trust']).toBe(0)
    expect(applyEffects(s, [{ counter: 'trust', add: 9, max: 3 }], data).counters['trust']).toBe(3)
  })

  it('効果のIDに抽選結果（{alien} など）を使える', () => {
    const s = applyEffects(awake(), [{ discover: '{alien}' }], data)
    expect(s.discovered).toEqual(['swarm'])
  })

  it('結末の後ろに書いた記録の効果も残る。移動の効果は無視する', () => {
    const s = awake()
    const after = applyEffects(s, [{ ending: 'test_good' }, { log: '最後に' }, { meet: 'rio' }, { launch: true }], data)
    expect(after.mode).toEqual({ kind: 'ending', ending: 'test_good' })
    expect(after.log.map((l) => l.text)).toContain('最後に')
    expect(after.met).toContain('rio')
    expect(after.poi).toBe(s.poi)
  })
})

describe('鍵となった選択の記録', () => {
  it('選んだ言葉と、その場面の最後の一文を一緒に残す', () => {
    const s = play(inScene(awake(), 'test_bridge'), choose(0))
    expect(s.log).toEqual([
      { text: '日誌を持ち出した', choice: '日誌を取る', quote: '航海日誌がある。', place: 'wreck', area: 'hulk', side: false },
    ])
  })

  it('共通の出来事の記録は脇の記録として、2つまでしか残さない', () => {
    let s = awake()
    for (let i = 0; i < 3; i++) s = play(inScene(s, 'merchant'), choose(0))
    expect(s.log.filter((l) => l.side)).toHaveLength(2)
    expect(s.log.every((l) => l.side)).toBe(true)
  })

  it('物語の記録は12個まで。脇の記録に押し出されない', () => {
    const logs: Effect[] = Array.from({ length: 13 }, (_, i) => ({ log: `記録${i}` }))
    let s = applyEffects(inScene(awake(), 'test_bridge'), logs, data)
    s = play(inScene(s, 'merchant'), choose(0))
    const story = s.log.filter((l) => !l.side)
    expect(story).toHaveLength(12)
    expect(story[0]?.text).toBe('記録1')
    expect(s.log.filter((l) => l.side)).toHaveLength(1)
  })
})

describe('地上と宇宙', () => {
  it('地上で船に戻ると、酸素が満タンになる', () => {
    const s = { ...awake(), x: 2, y: 3, stats: { ...awake().stats, oxygen: 3 } }
    const after = play(s, { type: 'move', dir: 'left' })
    expect(after.stats.oxygen).toBe(after.stats.maxOxygen)
    expect(after.mode).toEqual({ kind: 'scene', scene: 'test_ship' })
  })

  it('封鎖された場所には降りられず、店も閉まる', () => {
    const run = runWithP1()
    const locked = { ...run, flags: { ...run.flags, lockdown: true } }
    const refused = play(hovering(locked, 'p1'), { type: 'approach' })
    expect(refused.poi).toBeNull()
    expect(refused.message).toBe('p1の地は封鎖されている。')
    expect(play(hovering(run, 'p1'), { type: 'approach' }).poi).toBe('p1')
    const docked: RunState = { ...locked, poi: 'p1', area: 'p1', x: 4, y: 3, mode: { kind: 'explore' } }
    const shop = play(docked, { type: 'move', dir: 'right' })
    expect(shop.mode).toEqual({ kind: 'explore' })
    expect(shop.message).toBe('p1の地は封鎖されている。')
  })

  it('物語ごとの漂流の場面に移る', () => {
    const custom = fixtureData((raw) => editStory(raw, (st) => ({ ...st, adriftScene: 'test_quiet' })))
    const run = play(createRun('ソラ', 1, custom), choose(0))
    const s: RunState = { ...run, poi: null, mode: { kind: 'space' }, ship: { x: 0, y: 0, vx: 0, vy: 0, angle: 0 }, stats: { ...run.stats, fuel: 0 } }
    const after = reduce(s, { type: 'fly', input: { thrust: 0, turn: 0 }, dt: 0.05 }, custom)
    expect(after.mode).toEqual({ kind: 'scene', scene: 'test_quiet' })
  })

  it('出来事の場面にも抽選結果を使える', () => {
    const custom = fixtureData((raw) =>
      editStory(raw, (st) => ({
        ...st,
        events: [{ id: 'talk_id', at: 'ship', scene: 'test_truth_{identity}', priority: 9 }, ...(st['events'] as unknown[])],
      })),
    )
    const run = withPicks(play(createRun('ソラ', 1, custom), choose(0)), { identity: 'android' })
    const after = reduce(inScene(run, 'test_ship'), choose(1), custom)
    expect(after.mode).toEqual({ kind: 'scene', scene: 'test_truth_android' })
  })
})

describe('物語の場面の置き方', () => {
  const placed = fixtureData((raw) =>
    editStory(raw, (st) => ({
      ...st,
      start: { ...(st['start'] as object), area: 's1' },
      beats: [
        ...(st['beats'] as unknown[]),
        { id: 'b_android', chapter: 'c2', at: 'signal', when: { pick: 'identity', is: 'android' }, scene: 'test_signal', glyph: '機' },
        { id: 'b_pref', chapter: 'c2', at: { kind: 'planet', prefer: ['p2'] }, scene: 'test_planet2', glyph: '好' },
        { id: 'b_away', chapter: 'c2', at: { kind: 'station', awayFromStart: true }, scene: 'test_quiet', glyph: '遠' },
      ],
    })),
  )

  it('抽選結果だけで出番がないと決まる場面は、置かない', () => {
    for (let seed = 0; seed < 30; seed++) {
      const setup = createSetup(seed, placed)
      expect(setup.beats['b_android'] === undefined).toBe(setup.picks['identity'] !== 'android')
    }
  })

  it('好みの地図があれば、その地図を星域に入れてそこに置く', () => {
    for (let seed = 0; seed < 30; seed++) {
      const setup = createSetup(seed, placed)
      expect(setup.beats['b_pref']?.poi).toBe('p2')
    }
  })

  it('awayFromStart なら始まりの場所には置かない', () => {
    for (let seed = 0; seed < 30; seed++) {
      expect(createSetup(seed, placed).beats['b_away']?.poi).toBe('s2')
    }
  })
})

describe('検査の改善', () => {
  it('新しい仕組みを使った正しいデータでは何も見つからない', () => {
    expect(validateData(data)).toEqual([])
  })

  it('「X」と「X でない」（is: false）の組を、必ず選べる選択肢とみなす', () => {
    const custom = fixtureData((raw) =>
      addScenes(raw, [
        {
          id: 'test_pair',
          text: [{ t: '分かれ道。' }],
          choices: [
            { label: '右', when: { flag: 'x' } },
            { label: '左', when: { flag: 'x', is: false }, next: 'test_pair' },
          ],
        },
      ]),
    )
    const errors = validateData(custom).join('\n')
    expect(errors).not.toContain('必ず選べる')
  })

  it('出来事の場面に抽選結果を使っても、入れる場面とみなす', () => {
    const custom = fixtureData((raw) =>
      addScenes(
        editStory(raw, (st) => ({ ...st, events: [...(st['events'] as unknown[]), { id: 'ev_id', at: 'ship', scene: 'test_ev_{identity}' }] })),
        ['clone', 'android'].map((id) => ({ id: `test_ev_${id}`, text: [{ t: '話。' }], choices: [{ label: 'うん' }] })),
      ),
    )
    expect(validateData(custom).join('\n')).not.toContain('どこからも入れません')
  })

  it('条件のない候補がない目的、知らない言葉、存在しない人物を見つける', () => {
    const custom = fixtureData((raw) =>
      addScenes(
        editStory(raw, (st) => ({
          ...st,
          chapters: [{ id: 'c1', goal: [{ t: '探す', when: { flag: 'x' } }] }, { id: 'c2', goal: '{nokin}へ' }],
        })),
        [{ id: 'test_bad', text: [{ t: '…' }], choices: [{ label: '去る', effects: [{ leave: 'nobody' }, { goto: 'no_scene' }] }] }],
      ),
    )
    const errors = validateData(custom).join('\n')
    expect(errors).toContain('章 c1 の目的: 条件のない候補がありません')
    expect(errors).toContain('使えない差し込み語 {nokin}')
    expect(errors).toContain('存在しない人物 nobody')
    expect(errors).toContain('存在しない場面 no_scene')
  })
})

describe('抽選だけで決まる条件', () => {
  it('抽選の条件だけなら真偽が決まり、他を含むと決まらない', () => {
    const picks = { identity: 'clone' }
    expect(checkPicksOnly(undefined, picks)).toBe(true)
    expect(checkPicksOnly({ pick: 'identity', is: 'clone' }, picks)).toBe(true)
    expect(checkPicksOnly({ not: { pick: 'identity', is: 'clone' } }, picks)).toBe(false)
    expect(checkPicksOnly({ not: { flag: 'x' } }, picks)).toBeNull()
    expect(checkPicksOnly({ all: [{ pick: 'identity', is: 'android' }, { flag: 'x' }] }, picks)).toBe(false)
    expect(checkPicksOnly({ all: [{ pick: 'identity', is: 'clone' }, { flag: 'x' }] }, picks)).toBeNull()
    expect(checkPicksOnly({ all: [{ pick: 'identity', is: 'clone' }] }, picks)).toBe(true)
    expect(checkPicksOnly({ any: [{ pick: 'identity', is: 'clone' }, { flag: 'x' }] }, picks)).toBe(true)
    expect(checkPicksOnly({ any: [{ pick: 'identity', is: 'android' }] }, picks)).toBe(false)
    expect(checkPicksOnly({ any: [{ pick: 'identity', is: 'android' }, { flag: 'x' }] }, picks)).toBeNull()
  })
})

describe('封鎖の場所の指定', () => {
  it('始まりの場所・場面の置かれた場所でも閉ざせる', () => {
    const closing = (at: unknown) =>
      fixtureData((raw) => editStory(raw, (st) => ({ ...st, closures: [{ at, block: ['land'], text: '降りられない。' }] })))
    const run = awake()
    const start = closing('start')
    expect(play(hovering(run, run.setup.startPoi), { type: 'approach' }).poi).toBe(run.setup.startPoi)
    expect(reduce(hovering(run, run.setup.startPoi), { type: 'approach' }, start).message).toBe('降りられない。')
    const planet = run.setup.beats['b_planet']?.poi ?? ''
    expect(reduce(hovering(run, planet), { type: 'approach' }, closing({ beat: 'b_planet' })).poi).toBeNull()
  })
})

describe('物語の検査（新しい書き方）', () => {
  it('壊れた好みの地図・封鎖・長すぎる人物の名前を見つける', () => {
    const custom = fixtureData((raw) =>
      editStory(raw, (st) => ({
        ...st,
        beats: [
          ...(st['beats'] as unknown[]),
          { id: 'b_bad', chapter: 'c2', at: { kind: 'planet', prefer: ['s1', 'nowhere'] }, scene: 'test_quiet', glyph: '悪' },
        ],
        closures: [
          { at: { beat: 'no_beat' }, block: ['land'], text: '閉。' },
          { at: { area: 'no_area' }, when: { item: 'nothing' }, block: ['shop'], text: '閉。' },
        ],
        cast: [{ id: 'long', name: 'とても長い名前の人物ですよ', role: '役', epilogue: [{ t: '…' }] }],
      })),
    )
    const errors = validateData(custom).join('\n')
    expect(errors).toContain('地図 s1 は planet ではありません')
    expect(errors).toContain('存在しない地図 nowhere')
    expect(errors).toContain('存在しない物語の場面 no_beat')
    expect(errors).toContain('存在しない地図 no_area')
    expect(errors).toContain('存在しない道具 nothing')
    expect(errors).toContain('人物 long の名前')
  })
})

describe('レビューで見つかった崩れ方', () => {
  it('記録の種類と場所は、効果の並び順ではなく選んだ時の場面で決まる', () => {
    const custom = fixtureData((raw) => ({
      ...raw,
      shared: [
        ...raw.shared,
        [{ id: 'side_jump', text: [{ t: '脇道だ。' }], choices: [{ label: '行く', effects: [{ goto: 'test_bridge' }, { launch: true }, { log: '脇道で決めた' }] }] }],
      ],
    }))
    const s = { ...awake(), mode: { kind: 'scene', scene: 'side_jump' } } as RunState
    const after = reduce(s, choose(0), custom)
    expect(after.log).toEqual([
      { text: '脇道で決めた', choice: '行く', quote: '脇道だ。', place: 'wreck', area: 'hulk', side: true },
    ])
  })

  it('置かれていない場面へ移る効果は、例外にせず何もしない', () => {
    const s = awake()
    const unplaced = { ...s, setup: { ...s.setup, beats: {} } }
    const after = applyEffects(unplaced, [{ land: 'b_planet' }], data)
    expect(after.poi).toBe(s.poi)
    expect(after.area).toBe(s.area)
  })

  it('置き場所が足りなくても周を作れる（同じ種類が満ちたら別の場所へ）', () => {
    const crowded = fixtureData((raw) =>
      editStory(raw, (st) => ({
        ...st,
        beats: [
          ...(st['beats'] as unknown[]),
          // 惑星1つ・駅1つの星域に、惑星の場面を4つ足す（惑星の枠からあふれる）
          ...Array.from({ length: 4 }, (_, i) => ({ id: `b_more${i}`, chapter: 'c2', at: 'planet', scene: 'test_quiet', glyph: '多' })),
          { id: 'b_by_signal', chapter: 'c2', at: { with: 'b_signal' }, scene: 'test_quiet', glyph: '隣' },
        ],
      })),
    )
    for (let seed = 1; seed <= 20; seed++) {
      const run = createRun('ソラ', seed, crowded)
      expect(Object.keys(run.setup.beats)).toHaveLength(crowded.stories['test']?.beats.length ?? 0)
      const pois = new Set(run.setup.sector.pois.map((p) => p.id))
      expect(Object.values(run.setup.beats).every((b) => pois.has(b.poi))).toBe(true)
    }
  })
})

describe('物語の検査（レビューで足したもの）', () => {
  it('組み込みと同じ名前の言葉と、信号の隣に置く場面を見つける', () => {
    const custom = fixtureData((raw) =>
      editStory(raw, (st) => ({
        ...st,
        words: { ...(st['words'] as object), ship: [{ t: '船' }] },
        beats: [...(st['beats'] as unknown[]), { id: 'b_by_signal', chapter: 'c2', at: { with: 'b_signal' }, scene: 'test_quiet', glyph: '隣' }],
      })),
    )
    const errors = validateData(custom).join('\n')
    expect(errors).toContain('言葉 {ship}: 組み込みの差し込み語と同じ名前は使えません')
    expect(errors).toContain('with の相手 b_signal は信号の場面なので、隣に置けません')
  })

  it('壊れた色は読み込みで止める', () => {
    expect(() =>
      fixtureData((raw) =>
        editStory(raw, (st) => ({ ...st, cast: [{ id: 'p', name: '彩', role: '役', look: { kind: 'human', color: 'red' }, epilogue: [{ t: '…' }] }] })),
      ),
    ).toThrow(/#rgb/)
  })

  it('カウンターの ID と範囲を検査する', () => {
    const custom = fixtureData((raw) =>
      addScenes(raw, [
        {
          id: 'test_counting',
          text: [{ t: '数える。' }],
          choices: [{ label: '数える', when: { counter: 'bad-id', gte: 1 }, effects: [{ counter: 'trust', add: 1, min: 5, max: 1 }] }],
        },
      ]),
    )
    const errors = validateData(custom).join('\n')
    expect(errors).toContain('カウンター bad-id のIDは英数字と _ だけにしてください')
    expect(errors).toContain('カウンター trust の min が max より大きい')
  })

  it('道具を使った時に行く場面は、どこからも入れない場面にならない', () => {
    const custom = fixtureData((raw) => ({
      ...raw,
      items: [...(raw.items as unknown[]), { id: 'map', name: '地図', kind: 'consumable', desc: '', price: 1, use: [{ goto: 'test_quiet' }] }],
    }))
    expect(validateData(custom).join('\n')).not.toContain('test_quiet: どこからも入れません')
  })
})

describe('物語の言葉の長さ', () => {
  it('言葉の中の差し込み語は、書いた長さではなく、取りうる最長の長さで数える', () => {
    const custom = fixtureData((raw) =>
      editStory(raw, (st) => ({ ...st, words: { ...(st['words'] as object), lab: [{ t: '{place:b_planet}の奥' }] } })),
    )
    const sizes = placeholderSizes(custom, custom.stories['test'] ?? null, 8)
    expect(sizes.get('lab')).toBe((sizes.get('place:b_planet') ?? 0) + 2)
  })
})

describe('燃料を買えるかの条件', () => {
  it('お金がその周の燃料の値段に届くかで決まる。is:false で逆になる', () => {
    const s = awake()
    const price = s.setup.fuelPrice
    expect(price).toBeGreaterThan(0)
    const rich = { ...s, stats: { ...s.stats, money: price } }
    const poor = { ...s, stats: { ...s.stats, money: price - 1 } }
    expect(check({ afford: 'fuel' }, rich)).toBe(true)
    expect(check({ afford: 'fuel' }, poor)).toBe(false)
    expect(check({ afford: 'fuel', is: false }, poor)).toBe(true)
  })
})

describe('別の場面の近くに置く', () => {
  it('相手の場所に最も近い、指定の種類の別の場所に置く', () => {
    const near = fixtureData((raw) =>
      editStory(raw, (st) => ({
        ...st,
        beats: [...(st['beats'] as unknown[]), { id: 'b_close', chapter: 'c2', at: { near: 'b_signal', place: 'station' }, scene: 'test_quiet', glyph: '近' }],
      })),
    )
    for (let seed = 1; seed <= 15; seed++) {
      const run = createRun('ソラ', seed, near)
      const pois = run.setup.sector.pois
      const partner = pois.find((p) => p.id === run.setup.beats['b_signal']?.poi)
      const placed = pois.find((p) => p.id === run.setup.beats['b_close']?.poi)
      const dist = (p: { x: number; y: number }) => Math.hypot(p.x - (partner?.x ?? 0), p.y - (partner?.y ?? 0))
      const closest = pois.filter((p) => p.kind === 'station').sort((a, b) => dist(a) - dist(b))[0]
      expect(placed?.id).toBe(closest?.id)
    }
  })

  it('近くに置く相手は、先に書いた場面でなければならない', () => {
    const bad = fixtureData((raw) =>
      editStory(raw, (st) => ({
        ...st,
        beats: [{ id: 'b_first', chapter: 'c1', at: { near: 'b_start' }, scene: 'test_quiet', glyph: '先' }, ...(st['beats'] as unknown[])],
      })),
    )
    expect(validateData(bad).join('\n')).toContain('near には先に書いた場面を指定してください')
  })
})

describe('場面に入った時の効果', () => {
  const withEnter = fixtureData((raw) =>
    addScenes(raw, [
      { id: 'test_enter_from', text: [{ t: '入口。' }], choices: [{ label: '進む', next: 'test_entered' }] },
      {
        id: 'test_entered',
        enter: [{ counter: 'visits', add: 1 }, { flag: 'loaded', value: false }],
        text: [{ t: '来た回数は{counter:visits}。' }],
        choices: [{ label: '戻る' }],
      },
    ]),
  )

  it('別の場面から入るたびに効果が起き、その結果が本文に出る', () => {
    let s: RunState = { ...awake(), flags: { loaded: true } }
    s = reduce({ ...s, mode: { kind: 'scene', scene: 'test_enter_from' } } as RunState, choose(0), withEnter)
    expect(s.mode).toEqual({ kind: 'scene', scene: 'test_entered' })
    expect(s.counters['visits']).toBe(1)
    expect(s.flags['loaded']).toBe(false)
    s = reduce(reduce(s, choose(0), withEnter), { type: 'move', dir: 'left' }, withEnter)
    const again = reduce({ ...s, mode: { kind: 'scene', scene: 'test_enter_from' } } as RunState, choose(0), withEnter)
    expect(again.counters['visits']).toBe(2)
  })

  it('入った時の効果に、場面や場所を動かす効果は使えない', () => {
    const bad = fixtureData((raw) =>
      addScenes(raw, [{ id: 'test_jumpy', enter: [{ goto: 'test_quiet' }], text: [{ t: '跳ぶ。' }], choices: [{ label: '戻る' }] }]),
    )
    expect(validateData(bad).join('\n')).toContain('場面 test_jumpy: 入った時の効果に、場面や場所を動かす効果（goto）は使えません')
  })
})
