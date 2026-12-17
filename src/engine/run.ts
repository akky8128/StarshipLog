import type { GameData, Story } from '../data/schema'
import { pickOptions } from './picks'
import { placeBeats, preferredAreas } from './placement'
import { createRng, pick, type Rng } from './rng'
import { createSector } from './sector'
import { enterScene } from './scene'
import type { RunSetup, RunState } from './state'

export { placeBeats } from './placement'

export const MAX_NAME_LENGTH = 8

/** 名前から制御文字と前後の空白を取り除き、最大文字数で切る */
export function sanitizeName(raw: string): string {
  const cleaned = raw.replace(/[\u0000-\u001f\u007f]/g, '').trim()
  return [...cleaned].slice(0, MAX_NAME_LENGTH).join('')
}

export function randomName(data: GameData, rng: Rng): string {
  return pick(rng, data.world.playerNames)
}

/** 遊ぶ物語を選ぶ。直前の周と同じ物語はなるべく避ける。 */
export function chooseStory(rng: Rng, data: GameData, lastStory: string | null): Story {
  const all = Object.values(data.stories)
  const fresh = all.filter((s) => s.id !== lastStory)
  return pick(rng, fresh.length > 0 ? fresh : all)
}

/** 歴史で決まる燃料の値段 */
export function historyFuelPrice(data: GameData, history: string | undefined): number {
  return data.world.histories.find((h) => h.id === history)?.fuelPrice ?? 0
}

export function createSetup(seed: number, data: GameData, lastStory: string | null = null): RunSetup {
  const rng = createRng(seed)
  const story = chooseStory(rng, data, lastStory)
  const options = pickOptions(data, story.id)
  const picks: Record<string, string> = {}
  Object.keys(options)
    .sort()
    .forEach((key) => {
      picks[key] = pick(rng, options[key] ?? []).id
    })
  const sector = createSector(rng, data, story, preferredAreas(story, picks))
  const startPoi = story.start.area
  return {
    story: story.id,
    picks,
    companionName: pick(rng, data.world.companionNames),
    shipName: pick(rng, data.world.shipNames),
    sector,
    startPoi,
    beats: placeBeats(rng, story, sector, startPoi, picks),
    fuelPrice: historyFuelPrice(data, picks['history']),
  }
}

export function createRun(playerName: string, seed: number, data: GameData, lastStory: string | null = null): RunState {
  const name = sanitizeName(playerName)
  if (name.length === 0) throw new Error('名前が入力されていません')
  const setup = createSetup(seed, data, lastStory)
  const story = data.stories[setup.story] as Story
  const area = data.areas[story.start.area]
  const poi = setup.sector.pois.find((p) => p.id === setup.startPoi)
  if (!area || !poi) throw new Error(`開始地点のデータがありません: ${story.start.area}`)
  const s = story.start.stats
  const run: RunState = {
    version: 3,
    seed,
    nonce: 0,
    playerName: name,
    setup,
    chapter: story.chapters[0]?.id ?? '',
    poi: poi.id,
    area: area.id,
    x: area.start.x,
    y: area.start.y,
    ship: { x: poi.x, y: poi.y + poi.r + 30, vx: 0, vy: 0, angle: -Math.PI / 2 },
    stats: { hp: s.hp, maxHp: s.hp, oxygen: s.oxygen, maxOxygen: s.maxOxygen, fuel: s.fuel, maxFuel: s.maxFuel, money: s.money },
    items: { ...(story.start.items ?? {}) },
    flags: {},
    counters: {},
    learned: [],
    discovered: [],
    met: [],
    left: [],
    seen: [],
    log: [],
    mode: { kind: 'scene', scene: story.start.scene },
    steps: 0,
    fuelAcc: 0,
    hurtAcc: 0,
    message: null,
  }
  // 始まりの場面にも「入った時の効果」を起こす
  return enterScene(null, run, data)
}
