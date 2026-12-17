import { buildGameData, type RawGameData } from '../src/data/load'
import type { GameData } from '../src/data/schema'
import type { RunState } from '../src/engine/state'

const slots = (y: number) => ({
  a: { x: 1, y, name: '坑道' },
  b: { x: 3, y, name: '観測所' },
  c: { x: 5, y, name: '裂け目' },
})

function area(id: string, kind: 'planet' | 'station' | 'wreck', extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id,
    name: `${id}の地`,
    kind,
    theme: 'rust',
    look: { color: '#a63', accent: '#fc8' },
    rows: ['#######', '#.....#', '#.%=..#', '#.....#', '#######'],
    start: { x: 3, y: 3 },
    hazard: { name: '毒ガス', damage: 10 },
    objects: [{ id: 'ship', x: 1, y: 3, glyph: '船', kind: 'ship' }],
    slots: slots(1),
    ...extra,
  }
}

/** エンジンのテスト用の小さな世界（検証前の生データ） */
export function fixtureRaw(): RawGameData {
  return {
    world: {
      sector: { width: 1200, height: 900, counts: { planet: 1, station: 1, wreck: 0, signal: 2 }, asteroids: 1, storms: 1 },
      flight: {
        accel: 100,
        maxSpeed: 200,
        turnRate: 3,
        drag: 0,
        fuelPerSec: 10,
        approach: 30,
        sensor: 300,
        asteroidDamagePerSec: 10,
        stormFuelPerSec: 5,
      },
      areaPools: { planet: ['p1', 'p2'], station: ['s1', 's2'], wreck: ['hulk'] },
      histories: [{ id: 'gate', name: '門の崩壊', desc: '', fuelPrice: 40, vars: { original: '博士' } }],
      aliens: [{ id: 'swarm', name: '群れ', ecology: '', taboo: '' }],
      personas: [{ id: 'doctor', name: '船医' }],
      companionNames: ['リオ'],
      shipNames: ['ミラ号'],
      playerNames: ['ソラ'],
      oxygenOutDamage: 5,
      products: {
        fuel: { name: '燃料', amount: 20, desc: '' },
        oxygen: { name: '酸素', amount: 30, price: 10, desc: '' },
      },
      adriftScene: 'adrift',
      deathEndings: { oxygen: 'death_oxygen', wounds: 'death_wounds' },
      events: [{ id: 'merchant', at: 'signal', scene: 'merchant' }],
      endings: [
        { id: 'death_oxygen', title: '酸素切れ', text: [{ t: '息が尽きた。' }] },
        { id: 'death_wounds', title: '力尽きる', text: [{ t: '倒れた。' }] },
      ],
    },
    items: [
      { id: 'tank', name: '酸素ボンベ', kind: 'consumable', desc: '', price: 20, use: [{ stat: 'oxygen', add: 50 }] },
      { id: 'suit', name: '防護服', kind: 'equipment', desc: '', price: 30, perks: { hazardImmune: true } },
      { id: 'plate', name: '装甲板', kind: 'equipment', desc: '', perks: { shield: 0.5 } },
    ],
    areas: [
      area('hulk', 'wreck', {
        objects: [
          { id: 'ship', x: 1, y: 3, glyph: '船', kind: 'ship' },
          { id: 'friend', x: 5, y: 3, glyph: '人', kind: 'npc', scene: 'friend' },
        ],
      }),
      area('p1', 'planet', {
        shop: ['tank', 'suit', 'fuel', 'oxygen'],
        objects: [
          { id: 'ship', x: 1, y: 3, glyph: '船', kind: 'ship' },
          { id: 'shop', x: 5, y: 3, glyph: '店', kind: 'shop' },
        ],
      }),
      area('p2', 'planet'),
      area('s1', 'station', { safeAll: true }),
      area('s2', 'station', { safeAll: true }),
    ],
    shared: [
      [
        {
          id: 'adrift',
          text: [{ t: '燃料が尽きた。' }],
          choices: [
            { label: '救難信号（お金30）', require: { stat: 'money', gte: 30 }, effects: [{ stat: 'money', add: -30 }, { stat: 'fuel', add: 20 }] },
            { label: '諦める', effects: [{ stat: 'hp', add: -999 }] },
          ],
        },
        { id: 'merchant', text: [{ t: '商人の船だ。' }], choices: [{ label: '別れる', effects: [{ log: '商人と別れた' }] }] },
        { id: 'friend', text: [{ t: 'やあ、{name}。' }], choices: [{ label: 'じゃあね' }] },
      ],
    ],
    stories: [
      {
        story: {
          id: 'test',
          name: '試しの物語',
          tagline: '試す',
          start: {
            stats: { hp: 100, oxygen: 20, maxOxygen: 50, fuel: 30, maxFuel: 100, money: 50 },
            area: 'hulk',
            scene: 'test_intro',
            items: { tank: 1 },
          },
          picks: { identity: [{ id: 'clone', name: 'クローン' }, { id: 'android', name: 'アンドロイド' }] },
          shipScene: 'test_ship',
          chapters: [
            { id: 'c1', goal: [{ t: '日誌を探す', when: { item: 'log', has: false } }, { t: '船を調べる' }] },
            { id: 'c2', goal: '{place:b_signal}へ向かう' },
          ],
          beats: [
            { id: 'b_start', chapter: 'c1', at: 'start', scene: 'test_bridge', glyph: '！' },
            { id: 'b_planet', chapter: 'c1', at: 'planet', scene: 'test_planet', glyph: '？', keep: true },
            { id: 'b_near', chapter: 'c2', at: { with: 'b_planet' }, scene: 'test_truth_{identity}', glyph: '真' },
            { id: 'b_signal', chapter: 'c2', at: 'signal', scene: 'test_signal', glyph: '信' },
          ],
          words: { kin: [{ t: 'イオナ', when: { pick: 'identity', is: 'clone' } }, { t: 'トーマ' }] },
          closures: [{ at: { area: 'p1' }, when: { flag: 'lockdown' }, block: ['land', 'shop'], text: '{here}は封鎖されている。' }],
          events: [
            { id: 'talk1', at: 'ship', scene: 'test_talk1', priority: 1, when: { chapter: 'c1' } },
            { id: 'talk2', at: 'ship', scene: 'test_talk2' },
          ],
          cast: [
            {
              id: 'rio',
              name: '{companion}',
              role: '仲間',
              look: { kind: 'human', color: '#c84' },
              epilogue: [{ t: '{companion}は笑っていた。', when: { counter: 'trust', gte: 1 } }, { t: '{companion}は去った。' }],
            },
          ],
          endings: [{ id: 'test_good', title: '良い結末', text: [{ t: '{name}は旅を終えた。' }] }],
          items: [{ id: 'log', name: '航海日誌', kind: 'key', desc: '' }],
        },
        areas: [],
        scenes: [
          [
            {
              id: 'test_intro',
              text: [
                { t: '目覚めた。' },
                { t: '機械の声がする。', who: 'AI', when: { pick: 'identity', is: 'android' } },
              ],
              choices: [
                { label: '起きる', effects: [{ meet: 'rio' }] },
                { label: '隠し', when: { flag: 'never' }, next: 'test_intro' },
              ],
            },
            {
              id: 'test_ship',
              text: [{ t: '{ship}だ。' }],
              choices: [
                { label: '飛び立つ', when: { docked: true }, effects: [{ launch: true }] },
                { label: '話す', effects: [{ event: 'ship', else: 'test_quiet' }] },
                { label: 'やめる' },
              ],
            },
            { id: 'test_quiet', text: [{ t: '静かだ。' }], choices: [{ label: '戻る' }, { label: 'もう一度', effects: [{ goto: 'test_ship' }] }] },
            { id: 'test_talk1', text: [{ t: '話1' }], choices: [{ label: 'うん', effects: [{ counter: 'trust', add: 1 }] }] },
            { id: 'test_talk2', text: [{ t: '話2' }], choices: [{ label: 'うん' }] },
            {
              id: 'test_bridge',
              text: [{ t: '航海日誌がある。' }],
              choices: [
                { label: '日誌を取る', effects: [{ give: 'log' }, { log: '日誌を持ち出した' }] },
                { label: '置いていく', effects: [{ log: '日誌を残した' }] },
              ],
            },
            {
              id: 'test_planet',
              text: [{ t: '{site:b_planet}に着いた。' }],
              choices: [
                { label: '賄賂（お金100）', require: { stat: 'money', gte: 100 }, effects: [{ done: 'b_planet' }, { chapter: 'c2' }] },
                { label: '調べる', effects: [{ done: 'b_planet' }, { chapter: 'c2' }], next: 'test_planet2' },
                { label: '後にする' },
              ],
            },
            { id: 'test_planet2', text: [{ t: '次は{place:b_signal}だ。' }], choices: [{ label: '行く' }] },
            {
              id: 'test_truth_clone',
              text: [{ t: 'あなたは{pick:identity}だ。' }],
              choices: [{ label: '受け入れる', effects: [{ learn: 'identity' }] }],
            },
            {
              id: 'test_truth_android',
              text: [{ t: 'あなたは{pick:identity}だ。' }],
              choices: [{ label: '受け入れる', effects: [{ learn: 'identity' }] }],
            },
            {
              id: 'test_signal',
              text: [{ t: '{a:name}がいる。{v:original}。' }],
              choices: [
                { label: '連れ去られる', effects: [{ land: 'b_planet' }], next: 'test_signal' },
                { label: '終える', effects: [{ discover: 'swarm' }, { ending: 'test_good' }] },
              ],
            },
          ],
        ],
      },
    ],
  }
}

/** エンジンのテスト用の小さな世界。edit で生データを差し替えた版も作れる。 */
export function fixtureData(edit: (raw: RawGameData) => RawGameData = (raw) => raw): GameData {
  return buildGameData(edit(fixtureRaw()))
}

type Json = Record<string, unknown>

/** テスト用の物語の定義だけを差し替える */
export function editStory(raw: RawGameData, edit: (story: Json) => Json): RawGameData {
  const [first, ...rest] = raw.stories
  if (!first) return raw
  return { ...raw, stories: [{ ...first, story: edit(first.story as Json) }, ...rest] }
}

/** テスト用の物語に場面を足す */
export function addScenes(raw: RawGameData, scenes: readonly Json[]): RawGameData {
  const [first, ...rest] = raw.stories
  if (!first) return raw
  return { ...raw, stories: [{ ...first, scenes: [...first.scenes, scenes] }, ...rest] }
}

/** 抽選結果を固定したい時に使う */
export function withPicks(state: RunState, picks: Record<string, string>): RunState {
  return { ...state, setup: { ...state.setup, picks: { ...state.setup.picks, ...picks } } }
}
