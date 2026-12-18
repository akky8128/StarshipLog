import { buildGameData, type RawGameData } from '../src/data/load'
import type { GameData } from '../src/data/schema'
import { createRun } from '../src/engine/run'
import type { RunState } from '../src/engine/state'

type Json = Record<string, unknown>

function place(id: string, kind: 'planet' | 'station' | 'wreck', orbit: number, map: Json, extra: Json = {}): Json {
  return {
    id,
    name: `${id}の地`,
    kind,
    desc: '試しの場所',
    orbit,
    look: { color: '#a63', accent: '#fc8' },
    map,
    spots: ['北の塔', '東の穴', '南の丘'],
    ...extra,
  }
}

const INDOOR_AIR = { style: 'indoor', theme: 'station', air: true }
const OUTDOOR = { style: 'outdoor', theme: 'rust', air: false, water: true, hazard: { name: '毒ガス', damage: 10 } }
const WRECK = { style: 'indoor', theme: 'wreck', air: false, hazard: { name: '漏電', damage: 7 } }

const scene = (id: string, text: string, choices: readonly Json[] = [{ label: '進む' }], extra: Json = {}): Json => ({
  id,
  text: [{ t: text }],
  choices,
  ...extra,
})

/**
 * エンジンのテスト用の小さな世界（検証前の生データ）。
 * 星系 alpha（港と岩の惑星）と、5光年離れた beta（駅と漂流船）。
 * シナリオ trip：alpha の港 → beta の寄港地1段 → alpha の岩の惑星（終点）。
 */
export function fixtureRaw(): RawGameData {
  return {
    world: {
      jobs: [
        { id: 'pilot', name: '操縦士', desc: '飛ぶのが仕事。', bonus: { fuel: 10, money: 5, items: { medpack: 1 } } },
        { id: 'cook', name: '料理人', desc: '食べさせるのが仕事。' },
      ],
      travel: { localFuelBase: 5, localFuelPerAu: 1, localDaysBase: 2, localDaysPerAu: 10, jumpFuelBase: 10, jumpFuelPerLy: 2, speed: 0.9, accelYears: 0.5 },
      hazards: [{ id: 'storm', name: '嵐', detour: { fuel: 5, days: 10 }, through: { hp: 20 } }],
      hazardChance: 0,
      branches: { min: 2, max: 2 },
      mishaps: { fuel: 'sh_fuel', wounds: 'sh_wounds', limit: 2, ending: 'end_lost' },
      oxygenOutDamage: 5,
      products: {
        fuel: { name: '燃料', amount: 20, price: 30, desc: '' },
        oxygen: { name: '酸素', amount: 30, price: 10, desc: '' },
      },
      shipNames: ['ミラ号'],
      playerNames: ['ソラ'],
      startNotes: ['note_world'],
      notes: [{ id: 'note_world', title: '世界', text: ['試しの世界。'] }],
      endings: [{ id: 'end_lost', title: '漂流', text: [{ t: '漂い続けた。' }] }],
    },
    items: [
      { id: 'medpack', name: '医療パック', kind: 'consumable', desc: '', price: 30, use: [{ stat: 'hp', add: 35 }] },
      { id: 'plate', name: '装甲板', kind: 'equipment', desc: '', price: 70, perks: { shield: 0.5 } },
    ],
    systems: [
      {
        id: 'alpha',
        name: 'アルファ',
        desc: '始まりの星系',
        star: 'yellow',
        x: 0,
        y: 0,
        note: { id: 'note_alpha', title: 'アルファ', text: ['ふるさと。'] },
        places: [
          place('a_port', 'station', 1, INDOOR_AIR, { shop: ['fuel', 'oxygen', 'medpack'], people: [{ id: 'clerk', kind: 'npc', look: { kind: 'human', outfit: 'plain' }, scene: 'sh_clerk' }] }),
          place('a_rock', 'planet', 3, OUTDOOR, { stopover: false }),
        ],
      },
      {
        id: 'beta',
        name: 'ベータ',
        desc: '遠い星系',
        star: 'blackhole',
        x: 3,
        y: 4,
        note: { id: 'note_beta', title: 'ベータ', text: ['遠い。'] },
        places: [
          place('b_base', 'station', 1, INDOOR_AIR, { timeWarp: { homeDays: 730, text: '時が歪む。故郷では2年が過ぎる。' } }),
          place('b_wreck', 'wreck', 2, WRECK),
        ],
      },
    ],
    shared: [
      [
        scene('sh_clerk', '受付の人が手を振った。'),
        scene('sh_fuel', '燃料が尽きた。助けが来た。', [{ label: '助けてもらう', effects: [{ stat: 'fuel', add: 40 }] }]),
        scene('sh_wounds', '医務室で目を覚ました。', [{ label: '休む', effects: [{ stat: 'hp', add: 50 }] }]),
      ],
    ],
    scenarios: [
      {
        def: {
          id: 'trip',
          name: '小さな旅',
          tagline: '港から岩の惑星へ。',
          jobs: ['pilot', 'cook'],
          kind: 'oneway',
          start: { stats: { hp: 100, oxygen: 30, maxOxygen: 30, fuel: 60, maxFuel: 100, money: 100 }, scene: 'trip_start' },
          route: [
            { stop: 'start', system: 'alpha', place: 'a_port', leaveWhen: { chapter: 'go' }, leaveText: 'まだ支度が済んでいない。' },
            { stops: 1, systems: ['beta'] },
            { stop: 'goal', system: 'alpha', place: 'a_rock' },
          ],
          beats: [
            { id: 'brief', stop: 'start', chapter: 'prep', scene: 'trip_brief', icon: 'trip_mate' },
            { id: 'finale', stop: 'goal', chapter: 'go', scene: 'trip_finale', auto: true },
          ],
          transit: [{ id: 'sleep', scene: 'trip_sleep', leg: 'jump' }],
          shipScene: 'trip_ship',
          chapters: [
            { id: 'prep', goal: '支度をする' },
            { id: 'go', goal: '{stop:goal}へ向かう' },
          ],
          cast: [{ id: 'trip_mate', name: 'リオ', role: '相棒', aboard: true, epilogue: [{ t: 'リオは今も飛んでいる。' }] }],
          endings: [{ id: 'trip_end', title: '着いた', text: [{ t: '{stop:goal}に着いた。' }] }],
        },
        scenes: [
          [
            scene('trip_start', '{name}は{job}として旅に出る。', [{ label: '始める', effects: [{ meet: 'trip_mate' }] }]),
            scene('trip_brief', '支度をした。', [{ label: '出発する', effects: [{ chapter: 'go' }, { log: '旅立ちを決めた' }] }]),
            scene('trip_sleep', '眠って目覚めた。故郷では{hometime}が過ぎた。'),
            scene('trip_finale', '岩の惑星に着いた。', [{ label: '終える', effects: [{ ending: 'trip_end' }] }]),
            scene('trip_ship', '船の中だ。', [
              { label: '出航する', when: { landed: true }, effects: [{ launch: true }] },
              { label: '航路図に戻る', when: { landed: false }, effects: [{ launch: true }] },
              { label: '外に出る', when: { landed: true } },
            ]),
          ],
        ],
      },
    ],
    events: [
      {
        def: {
          id: 'ev_test',
          name: '試しの出来事',
          icon: 'signal',
          where: { systems: ['beta'] },
          scene: 'ev_test_meet',
          cast: [{ id: 'ev_test_voice', name: 'ノア', role: '声の主', epilogue: [{ t: 'ノアは眠った。' }] }],
          outcomes: [
            { id: 'ev_test_ok', title: '助けた' },
            { id: 'ev_test_no', title: '去った' },
          ],
        },
        scenes: [
          [
            scene('ev_test_meet', '声がする。', [
              { label: '助ける', effects: [{ meet: 'ev_test_voice' }, { resolve: 'ev_test_ok' }, { stat: 'fuel', add: 10 }, { log: '声の主を助けた' }] },
              { label: '去る', effects: [{ resolve: 'ev_test_no' }] },
              { label: 'あとで来る' },
            ]),
          ],
        ],
      },
    ],
  }
}

export function fixtureData(edit: (raw: RawGameData) => RawGameData = (raw) => raw): GameData {
  return buildGameData(edit(fixtureRaw()))
}

/** シナリオの定義だけを書き換える */
export function editScenario(raw: RawGameData, edit: (def: Json) => Json): RawGameData {
  const [first, ...rest] = raw.scenarios
  if (!first) return raw
  return { ...raw, scenarios: [{ ...first, def: edit(first.def as Json) }, ...rest] }
}

/** シナリオに場面を足す */
export function addScenes(raw: RawGameData, scenes: readonly Json[]): RawGameData {
  const [first, ...rest] = raw.scenarios
  if (!first) return raw
  return { ...raw, scenarios: [{ ...first, scenes: [...first.scenes, scenes] }, ...rest] }
}

/** 始まりの場面を閉じて、出発地の地上に立った状態 */
export function startRun(data: GameData, seed = 1, job = 'pilot'): RunState {
  const run = createRun('ソラ', seed, data, 'trip', job)
  return { ...run, mode: { kind: 'explore' } }
}
