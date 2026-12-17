import { describe, expect, it } from 'vitest'
import type { Area, GameData, Scene } from '../src/data/schema'
import { validateData } from '../src/data/validate'
import { fixtureData } from './fixture'

const base = fixtureData()

function withScene(data: GameData, scene: Scene): GameData {
  return { ...data, scenes: { ...data.scenes, [scene.id]: scene } }
}

function withArea(data: GameData, area: Area): GameData {
  return { ...data, areas: { ...data.areas, [area.id]: area } }
}

function errorsFor(data: GameData): string {
  return validateData(data).join('\n')
}

describe('データの検査（壊れたデータを見つける）', () => {
  it('正しいデータでは何も見つからない', () => {
    expect(validateData(base)).toEqual([])
  })

  it('存在しないものへの参照を見つける', () => {
    const bad: Scene = {
      id: 'test_bad',
      text: [{ t: '壊れた場面', when: { item: 'nothing' } }],
      choices: [
        {
          label: '壊す',
          when: { all: [{ pick: 'identity', is: 'ghost' }, { any: [{ chapter: 'c9' }, { not: { met: 'nobody' } }] }] },
          effects: [
            { give: 'nothing' },
            { take: 'nothing' },
            { ending: 'no_end' },
            { discover: 'no_alien' },
            { learn: 'no_pick' },
            { chapter: 'c9' },
            { done: 'no_beat' },
            { land: 'no_beat' },
            { meet: 'nobody' },
            { event: 'ship', else: 'no_scene' },
          ],
          next: 'test_truth_{identity}_x',
        },
        { label: '地図', when: { area: 'no_area' } },
        { label: '抽選', when: { pick: 'no_pick', is: 'x' } },
      ],
    }
    const errors = errorsFor(withScene(base, bad))
    ;[
      '存在しない道具 nothing',
      'identity に ghost はありません',
      '存在しない章 c9',
      '存在しない人物 nobody',
      '存在しない結末 no_end',
      '存在しない異星の存在 no_alien',
      '存在しない抽選項目 no_pick',
      '存在しない物語の場面 no_beat',
      '存在しない場面 no_scene',
      '存在しない場面 test_truth_clone_x',
      '存在しない地図 no_area',
    ].forEach((msg) => expect(errors).toContain(msg))
  })

  it('長すぎる文章・選択肢と、必ず選べる選択肢がない場面を見つける', () => {
    const long = 'あ'.repeat(51)
    const bad: Scene = {
      id: 'test_long',
      text: [{ t: long, who: 'とても長い名前の話し手さんです' }],
      choices: [
        { label: 'い'.repeat(31), when: { flag: 'x' }, effects: [{ log: 'う'.repeat(31) }] },
        { label: '払う', require: { stat: 'money', gte: 10 } },
      ],
    }
    const errors = errorsFor(withScene(base, bad))
    expect(errors).toContain('test_long 1ページ目')
    expect(errors).toContain('話し手')
    expect(errors).toContain('選択の記録')
    expect(errors).toContain('必ず選べる選択肢がありません')
  })

  it('X と not X の組があれば、必ず選べるとみなす', () => {
    const ok: Scene = {
      id: 'test_pair',
      text: [{ t: '分かれ道' }],
      choices: [
        { label: '左', when: { flag: 'x' } },
        { label: '右', when: { not: { flag: 'x' } } },
      ],
    }
    expect(errorsFor(withScene(base, ok))).not.toContain('必ず選べる選択肢がありません')
  })

  it('どこからも入れない場面を見つける', () => {
    const lonely: Scene = { id: 'test_lonely', text: [{ t: 'ひとり' }], choices: [{ label: '戻る' }] }
    expect(errorsFor(withScene(base, lonely))).toContain('test_lonely')
  })

  it('壊れた地図を見つける', () => {
    const hulk = base.areas['hulk'] as Area
    const broken: Area = {
      ...hulk,
      id: 'broken',
      rows: ['#######', '#..?..#', '#.....', '#######'],
      start: { x: 0, y: 0 },
      shop: ['no_item'],
      objects: [
        { id: 'ship', x: 0, y: 0, glyph: '船', kind: 'ship' },
        { id: 'ghost', x: 2, y: 1, glyph: '人', kind: 'npc' },
        { id: 'lost', x: 2, y: 1, glyph: '物', kind: 'thing', scene: 'no_scene' },
      ],
    }
    const errors = errorsFor(withArea(base, broken))
    ;['幅が', "未知の地形 '?'", '歩けない地形の上', '他の物と重なっています', '開始地点が歩けない', '開始地点に物が置かれています', '場面がありません', '店の品 no_item'].forEach(
      (msg) => expect(errors).toContain(msg),
    )
  })
})
