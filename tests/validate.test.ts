import { describe, expect, it } from 'vitest'
import { buildGameData } from '../src/data/load'
import { validateData } from '../src/data/validate'
import { addScenes, editScenario, fixtureData, fixtureRaw } from './fixture'

describe('データの検査', () => {
  it('試しの世界には矛盾がない', () => {
    expect(validateData(fixtureData())).toEqual([])
  })

  it('船内の場面に出航する選択肢が無ければ指摘する', () => {
    const raw = editScenario(fixtureRaw(), (def) => ({ ...def, shipScene: 'trip_start' }))
    expect(validateData(buildGameData(raw))).toContain('シナリオ trip: 船内の場面に、出航する（launch）選択肢がありません')
  })

  it('最後の寄港地に物語の場面が無ければ指摘する', () => {
    const raw = editScenario(fixtureRaw(), (def) => ({ ...def, beats: (def['beats'] as { id: string }[]).filter((b) => b.id !== 'finale') }))
    const problems = validateData(buildGameData(raw))
    expect(problems).toContain('シナリオ trip: 最後の寄港地 goal に物語の場面がありません')
  })

  it('1ページが50文字を超えたり、使えない差し込み語があれば指摘する', () => {
    const long = 'あ'.repeat(51)
    const raw = addScenes(fixtureRaw(), [{ id: 'trip_long', text: [{ t: long }, { t: '{companion}が言った。' }], choices: [{ label: '進む' }] }])
    const problems = validateData(buildGameData(raw))
    expect(problems.some((p) => p.includes('trip_long') && p.includes('長すぎます'))).toBe(true)
    expect(problems.some((p) => p.includes('使えない差し込み語 {companion}'))).toBe(true)
    expect(problems).toContain('場面 trip_long: どこからも入れません')
  })

  it('選ばれない結びや、置ける場所の無いイベントを指摘する', () => {
    const raw = fixtureRaw()
    const [event] = raw.events
    if (!event) throw new Error('no event')
    const def = event.def as Record<string, unknown>
    const edited = { ...raw, events: [{ ...event, def: { ...def, where: { places: ['a_rock'] }, outcomes: [...(def['outcomes'] as object[]), { id: 'ev_test_lost', title: '迷った' }] } }] }
    const problems = validateData(buildGameData(edited))
    expect(problems).toContain('イベント ev_test: 置ける寄港地がありません')
    expect(problems).toContain('イベント ev_test: 結び ev_test_lost を選ぶ場面がありません')
  })

  it('人物が4人以上なら読み込まない', () => {
    const cast = [1, 2, 3, 4].map((i) => ({ id: `trip_p${i}`, name: `人${i}`, role: '人', epilogue: [{ t: '…' }] }))
    expect(() => buildGameData(editScenario(fixtureRaw(), (def) => ({ ...def, cast })))).toThrow()
  })

  it('自由な寄港地の候補が足りなければ指摘する', () => {
    const raw = editScenario(fixtureRaw(), (def) => ({ ...def, route: [...(def['route'] as object[]).slice(0, 1), { stops: 2, systems: ['beta'] }, ...(def['route'] as object[]).slice(2)] }))
    expect(validateData(buildGameData(raw)).some((p) => p.includes('寄港地の候補が足りません'))).toBe(true)
  })

  it('存在しない物や、持ち主の違う結びを指せば指摘する', () => {
    const when = {
      all: [
        { at: 'nowhere' },
        { system: 'gamma' },
        { stop: 'moon' },
        { job: 'king' },
        { resolved: 'ev_none' },
        { resolved: 'ev_test', is: 'ev_test_maybe' },
        { item: 'sword' },
        { pick: 'mood', is: 'calm' },
        { chapter: 'epilogue' },
        { met: 'stranger' },
        { left: 'stranger' },
        { seen: 'trip_nothing' },
        { counter: 'bad id' },
      ],
    }
    const effects = [
      { give: 'sword' },
      { take: 'sword' },
      { ending: 'end_none' },
      { meet: 'stranger' },
      { leave: 'stranger' },
      { rejoin: 'stranger' },
      { note: 'note_none' },
      { goto: 'trip_nothing' },
      { chapter: 'epilogue' },
      { done: 'no_beat' },
      { resolve: 'ev_none' },
      { counter: 'n', add: 1, min: 5, max: 1 },
      { log: 'あ'.repeat(31), quote: 'い'.repeat(51) },
      { if: { flag: 'x' }, then: [{ give: 'shield' }], else: [] },
    ]
    const raw = addScenes(fixtureRaw(), [{ id: 'trip_bad', text: [{ t: '試す。', when }], choices: [{ label: '進む', effects }] }])
    const problems = validateData(buildGameData(raw)).filter((p) => p.includes('trip_bad'))
    const expected = [
      '存在しない場所 nowhere',
      '存在しない星系 gamma',
      '存在しない寄港地 moon',
      '存在しない職業 king',
      '存在しないイベント ev_none',
      'ev_test に結び ev_test_maybe はありません',
      '存在しない道具 sword',
      '存在しない抽選項目 mood',
      '存在しない章 epilogue',
      '存在しない人物 stranger',
      '存在しない場面 trip_nothing',
      'カウンター bad id のIDは英数字と _ だけにしてください',
      '存在しない結末 end_none',
      '存在しない日誌の項目 note_none',
      '存在しない物語の場面 no_beat',
      '存在しないイベントの結び ev_none',
      'カウンター n の min が max より大きい',
      '存在しない道具 shield',
    ]
    expected.forEach((text) => expect(problems.some((p) => p.includes(text)), text).toBe(true))
    expect(problems.some((p) => p.includes('選択の記録') && p.includes('長すぎます'))).toBe(true)
    expect(problems.some((p) => p.includes('記録に添える一文') && p.includes('長すぎます'))).toBe(true)
  })

  it('イベントの場面から別のイベントの結びを選んだり、寄港地の条件を使えば指摘する', () => {
    const raw = fixtureRaw()
    const [event] = raw.events
    if (!event) throw new Error('no event')
    const extra = { id: 'ev_test_wrong', text: [{ t: '迷う。', when: { stop: 'goal' } }], choices: [{ label: '戻る', effects: [{ resolve: 'ev_test_ok' }, { chapter: 'go' }] }] }
    const other = { ...event, def: { ...(event.def as object), id: 'ev_other', scene: 'ev_other_meet', cast: [], outcomes: [{ id: 'ev_other_end', title: '終わり' }] }, scenes: [[{ id: 'ev_other_meet', text: [{ t: '静か。' }], choices: [{ label: '去る', effects: [{ resolve: 'ev_test_ok' }] }] }]] }
    const edited = { ...raw, events: [{ ...event, scenes: [...event.scenes, [extra]] }, other] }
    const problems = validateData(buildGameData(edited))
    expect(problems.some((p) => p.includes('ev_other_meet') && p.includes('結び ev_test_ok は別のイベントのものです'))).toBe(true)
    expect(problems.some((p) => p.includes('ev_test_wrong') && p.includes('寄港地の条件 stop はシナリオの場面でだけ使えます'))).toBe(true)
    expect(problems.some((p) => p.includes('ev_test_wrong') && p.includes('存在しない章 go'))).toBe(true)
  })

  it('前の段が候補を使い切ると後の段に寄港地が残らない航路を指摘する（どの段も1つずつなら足りていても）', () => {
    const raw = editScenario(fixtureRaw(), (def) => {
      const route = def['route'] as object[]
      return { ...def, route: [route[0], { stops: 1, systems: ['beta'] }, { stops: 1, systems: ['beta'] }, route[route.length - 1]] }
    })
    const problems = validateData(buildGameData(raw))
    expect(problems.some((p) => p.includes('自由な段 2') && p.includes('前の段'))).toBe(true)
    expect(problems.some((p) => p.includes('自由な段 1') && p.includes('前の段'))).toBe(false)
  })
})

describe('世界の設定', () => {
  it('自由な段の候補の数は、max が min 以上で4つまで', () => {
    const raw = fixtureRaw()
    const withBranches = (branches: object) => ({ ...raw, world: { ...(raw.world as object), branches } })
    expect(() => buildGameData(withBranches({ min: 3, max: 2 }))).toThrow(/max は min 以上/)
    expect(() => buildGameData(withBranches({ min: 1, max: 5 }))).toThrow()
    expect(() => buildGameData(withBranches({ min: 2, max: 4 }))).not.toThrow()
  })
})

describe('地図に置く物の絵', () => {
  it('物語の場所の絵は、決まった絵か、その物語の登場人物の ID。物には絵が要る', () => {
    const raw = editScenario(fixtureRaw(), (def) => ({
      ...def,
      beats: (def['beats'] as Record<string, unknown>[]).map((b) => (b['id'] === 'brief' ? { ...b, icon: 'dragon' } : b)),
    }))
    const problems = validateData(buildGameData(raw))
    expect(problems.some((p) => p.includes('brief') && p.includes('dragon'))).toBe(true)
    expect(validateData(buildGameData(fixtureRaw()))).toEqual([])
  })

  it('地図に置く場面に絵が無ければ指摘する', () => {
    const raw = editScenario(fixtureRaw(), (def) => ({
      ...def,
      beats: (def['beats'] as Record<string, unknown>[]).map((b) => {
        const { icon: _icon, ...rest } = b
        return b['id'] === 'brief' ? rest : b
      }),
    }))
    expect(validateData(buildGameData(raw)).some((p) => p.includes('brief') && p.includes('icon'))).toBe(true)
  })
})
